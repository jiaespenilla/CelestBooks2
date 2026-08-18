/**
 * Organizations DTOs
 */

import { IsString, IsOptional, MaxLength, IsEmail, IsPhoneNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateOrganizationDto {
  @ApiPropertyOptional({ example: 'My Company Inc.' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ example: 'my-company' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  slug?: string;

  @ApiPropertyOptional({ example: '123-456-789' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationNumber?: string;

  @ApiPropertyOptional({ example: '000-000-000-000' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  taxIdNumber?: string;

  @ApiPropertyOptional({ example: 'admin@company.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  primaryEmail?: string;

  @ApiPropertyOptional({ example: '+63 2 8123 4567' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  primaryPhone?: string;

  @ApiPropertyOptional({ example: '123 Main St' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 'Makati' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'Metro Manila' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ example: '1200' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({ example: 'Philippines' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ example: 'Asia/Manila' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  timezone?: string;

  @ApiPropertyOptional({ example: 'PHP' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ example: 'https://example.com/logo.png' })
  @IsOptional()
  @IsString()
  logoUrl?: string;
}

export class UpdateOrganizationSettingsDto {
  @ApiProperty({
    example: {
      'payroll.payFrequency': 'SEMI_MONTHLY',
      'attendance.gracePeriodMinutes': 10,
    },
  })
  @ValidateNested({ each: true })
  @Type(() => Object)
  settings: Record<string, any>;
}

export class CreateOrganizationSettingDto {
  @ApiProperty({ example: 'payroll.payDay1' })
  @IsString()
  @MaxLength(100)
  key: string;

  @ApiProperty({ example: 15 })
  value: any;

  @ApiPropertyOptional({ example: 'First pay day of month' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'payroll' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;
}