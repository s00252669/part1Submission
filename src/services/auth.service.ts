import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { Types, mongo } from 'mongoose';
import { UserModel } from '../models/user.model';
import { RefreshTokenModel } from '../models/refreshToken.model';
import { env } from '../config/env';
import { UnauthorizedError, UserAlreadyExistsError } from '../utils/apperrors';

export interface TokenPayload {
  sub: string;   // the user's _id
  email: string;
  name: string;
}

export interface PublicUser {
  _id: string;
  name: string;
  email: string;
}

// login and refresh hand back to the controller
export interface AuthTokens {
  accessToken: string;  // short-lived JWT
  refreshToken: string; 
}

export const REFRESH_TOKEN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days


const hashOptions = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export class AuthService {

  async register(name: string, email: string, password: string): Promise<PublicUser> {
    const passwordHash = await argon2.hash(password, hashOptions);
    try {
      const user = await UserModel.create({ name, email, passwordHash });
     
      return { _id: user._id.toString(), name: user.name, email: user.email };
    } catch (error) {
      // 11000 = duplicate key, the unique index on email
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new UserAlreadyExistsError();
      }
      throw error;
    }
  }

  createToken(payload: TokenPayload): string {
    return jwt.sign(payload, env.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  verifyToken(token: string): TokenPayload {
   
    return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as TokenPayload;
  }

  async login(email: string, password: string): Promise<AuthTokens> {
    const user = await UserModel.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new UnauthorizedError('Invalid email or password');


    if (argon2.needsRehash(user.passwordHash, hashOptions)) {
      user.passwordHash = await argon2.hash(password, hashOptions);
      await user.save();
    }

    return this.issueTokens(user);
  }

  async getUserById(id: string): Promise<PublicUser> {
    const user = await UserModel.findById(id).lean();
    if (!user) throw new UnauthorizedError('User not found');
    return { _id: user._id.toString(), name: user.name, email: user.email };
  }

  
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const stored = await RefreshTokenModel.findOneAndDelete({
      tokenHash: this.hashRefreshToken(refreshToken),
    });

   
    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const user = await UserModel.findById(stored.userId);
    if (!user) throw new UnauthorizedError('User not found');

    return this.issueTokens(user);
  }

  async logout(refreshToken: string): Promise<void> {
    await RefreshTokenModel.deleteOne({ tokenHash: this.hashRefreshToken(refreshToken) });
  }

  private hashRefreshToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  // Creates a new access token
  private async issueTokens(user: { _id: Types.ObjectId; email: string; name: string }): Promise<AuthTokens> {
    
    const refreshToken = crypto.randomBytes(32).toString('base64url');

    await RefreshTokenModel.create({
      tokenHash: this.hashRefreshToken(refreshToken),
      userId: user._id,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_MS),
    });

    const accessToken = this.createToken({
      sub: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    return { accessToken, refreshToken };
  }
}