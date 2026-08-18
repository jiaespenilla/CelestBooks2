/**
 * MFA Service
 * Handles TOTP (Time-based One-Time Password) for multi-factor authentication
 * Compatible with Google Authenticator, Authy, Microsoft Authenticator, etc.
 */

import { Injectable } from '@nestjs/common';
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';

@Injectable()
export class MfaService {
  /**
   * Generate a new TOTP secret for a user
   * Returns secret (base32), otpauth URL, and QR code data URL
   */
  generateSecret(accountName: string, issuer = 'CelestPulse') {
    const secret = speakeasy.generateSecret({
      name: accountName,
      issuer,
      length: 20,
    });

    return {
      secret: secret.base32,
      otpauthUrl: secret.otpauth_url,
      qrCodeUrl: '', // Will be filled by generateQrCode
    };
  }

  /**
   * Generate QR code data URL for the otpauth URL
   */
  async generateQrCode(otpauthUrl: string): Promise<string> {
    try {
      return await qrcode.toDataURL(otpauthUrl);
    } catch (error) {
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Verify a TOTP token against a secret
   * Uses a window of 1 (allows previous/next 30-second window for clock drift)
   */
  async verifyToken(secret: string, token: string, window = 1): Promise<boolean> {
    try {
      const verified = speakeasy.totp.verify({
        secret,
        encoding: 'base32',
        token,
        window,
        step: 30, // 30-second periods
      });
      return verified;
    } catch {
      return false;
    }
  }

  /**
   * Generate a backup code (for recovery)
   * In production, store hashed versions and mark as used
   */
  generateBackupCodes(count = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      // 8-character alphanumeric codes
      const code = Math.random().toString(36).substring(2, 10).toUpperCase();
      codes.push(code);
    }
    return codes;
  }

  /**
   * Verify a backup code
   * In production, check against stored hashed codes and mark as used
   */
  async verifyBackupCode(storedCodes: string[], providedCode: string): Promise<boolean> {
    // In production: hash providedCode and compare with stored hashes
    // Then remove the used code from the list
    return storedCodes.includes(providedCode.toUpperCase());
  }
}