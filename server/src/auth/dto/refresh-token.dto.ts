import { IsString } from 'class-validator';

export class RefreshTokenDto {
  @IsString()
  refreshToken: string; // 刷新令牌本体：登录时发的那张 7 天长票
}
