import { IsEmail, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class InviteMemberDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  firstName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  lastName?: string;

  /**
   * Optional starting password for a new user. When set, the login works
   * immediately (share it with the person); otherwise they are INVITED.
   */
  @IsOptional()
  @IsString()
  @Length(8, 128)
  password?: string;

  /** A role scoped to the active business (see GET /rbac/roles). */
  @IsUUID()
  roleId!: string;

  /** Optional: scope this member to a single branch. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
