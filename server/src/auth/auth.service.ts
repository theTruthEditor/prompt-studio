import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService, // 仓库管理部（@Global 的效果：没写 imports 也注入成功了）
    private readonly jwtService: JwtService, // 门票印刷机
  ) {}

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (exists) throw new ConflictException('该邮箱已注册'); // 409——R6 教过的"冲突"码，又见面了

    const hash = await bcrypt.hash(dto.password, 10); // 明文密码 → 哈希乱码（10 = 加固轮数）
    const user = await this.prisma.user.create({
      data: { email: dto.email, nickname: dto.nickname, passwordHash: hash },
      select: { id: true, email: true, nickname: true, createdAt: true }, // 只挑这些字段返回——passwordHash 永不出门
    });
    return this.issueTokens(user.id);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('邮箱或密码错误'); // 401——登录接口只有 401（R7 的实现）
    }
    return this.issueTokens(user.id);
  }

  private issueTokens(userId: number) {
    return {
      // 【type 声明 = 防令牌混用】同一个密钥签出来的两种票，验签时都合法——
      // 若不加 type，7 天的刷新票就能当 2 小时的访问票拿去调接口（长票变万能钥匙）。
      // 访问票标 access，刷新票标 refresh，各走各的门
      accessToken: this.jwtService.sign(
        { sub: userId, type: 'access' },
        { expiresIn: '2h' },
      ),
      refreshToken: this.jwtService.sign(
        { sub: userId, type: 'refresh' },
        { expiresIn: '7d' },
      ),
    };
  }

  /**
   * 用刷新令牌换一对新令牌（模块 4：双令牌刷新，v1 无状态轮换版）
   * 流程：验签 → 验类型（必须是 refresh 票）→ 验人还在 → 发新对
   * v1 的诚实代价：旧刷新票撤不回（JWT 无状态，没有黑名单），
   * 它在 7 天内一直有效——真要"立刻作废旧票"得入库记账，面试 talking point
   */
  async refresh(refreshToken: string) {
    let payload: { sub: number; type: string };
    try {
      payload = this.jwtService.verify(refreshToken); // 验签：签名对不对+过期没
    } catch {
      throw new UnauthorizedException('登录已过期，请重新登录'); // 假票/过期票统一 401
    }
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('这不是刷新令牌'); // 拿访问票来充数 → 拒
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user) {
      throw new UnauthorizedException('登录已过期，请重新登录'); // 人没了（注销/删号）也统一话术
    }
    return this.issueTokens(user.id); // 轮换：旧票换新对（新 access + 新 refresh）
  }
}
