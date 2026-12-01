import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), // 从 Authorization: Bearer xxx 里取 token
      ignoreExpiration: false, // 过期的一律拒收
      secretOrKey: process.env.JWT_SECRET!, // 用 .env 里的密钥验签名（! 告诉 TS：我保证它有值）
    });
  }

  validate(payload: { sub: number; type?: string }) {
    // 【堵令牌混用】业务接口只收 access 票：同密钥签的 refresh 票验签也能过，
    // 不查 type 的话 7 天长票就能当 2 小时短票用（万能钥匙漏洞补全）
    // 旧版票没有 type 字段 → undefined ≠ 'access' → 一律重登（载荷结构变更=全量旧票作废）
    if (payload.type !== 'access') {
      throw new UnauthorizedException('无效的访问令牌');
    }
    // 代码能走到这一行，说明签名验证已通过（passport-jwt 干的）
    // 返回的对象会被 Nest 暂存，以后受保护接口里能直接拿到当前用户
    // token 里只签了 sub，所以这里也只返回 id（email 没进 token，返回它只会是 undefined）
    return { id: payload.sub };
  }
}
