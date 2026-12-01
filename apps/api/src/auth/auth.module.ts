import { Body, ConflictException, Controller, Get, Global, Injectable, Module, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { loginSchema, registerSchema } from '../common/schemas';
import { CurrentUser, JwtGuard, JwtUser } from './jwt.guard';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  private sign(u: { id: string; email: string; name: string | null }) {
    return this.jwt.signAsync({ sub: u.id, email: u.email, name: u.name });
  }

  /** Registers a user and gives them a personal household + main list. */
  async register(dto: z.infer<typeof registerSchema>) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) throw new ConflictException('Email already registered');
    const password = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({ data: { email: dto.email, password, name: dto.name ?? null } });
    const display = dto.name ?? dto.email.split('@')[0];
    const hh = await this.prisma.household.create({
      data: {
        name: `${display}'s Home`,
        members: { create: { userId: user.id, role: 'OWNER' } },
        lists: { create: { title: 'Main List' } },
      },
    });
    return { token: await this.sign(user), user: this.public(user), householdId: hh.id };
  }

  async login(dto: z.infer<typeof loginSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const m = await this.prisma.householdMember.findFirst({ where: { userId: user.id }, orderBy: { role: 'asc' } });
    return { token: await this.sign(user), user: this.public(user), householdId: m?.householdId ?? null };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { households: { include: { household: true } } },
    });
    return {
      ...this.public(user),
      households: user.households.map((m) => ({ id: m.householdId, name: m.household.name, role: m.role })),
    };
  }

  public(u: { id: string; email: string; name: string | null }) {
    return { id: u.id, email: u.email, name: u.name };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private svc: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body(new ZodPipe(registerSchema)) dto: z.infer<typeof registerSchema>) {
    return this.svc.register(dto);
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body(new ZodPipe(loginSchema)) dto: z.infer<typeof loginSchema>) {
    return this.svc.login(dto);
  }

  @Get('me')
  @UseGuards(JwtGuard)
  me(@CurrentUser() u: JwtUser) {
    return this.svc.me(u.sub);
  }
}

@Global()
@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'dev-secret-change-me',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard],
  exports: [JwtGuard],
})
export class AuthModule {}
