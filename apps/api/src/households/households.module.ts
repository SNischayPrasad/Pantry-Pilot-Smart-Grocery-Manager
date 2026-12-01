import { Body, ConflictException, Controller, Delete, Get, Injectable, Module, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { householdSchema, inviteSchema } from '../common/schemas';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

@Injectable()
export class HouseholdsService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  mine(userId: string) {
    return this.prisma.household.findMany({
      where: { members: { some: { userId } } },
      include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  create(userId: string, name: string) {
    return this.prisma.household.create({
      data: {
        name,
        members: { create: { userId, role: 'OWNER' } },
        lists: { create: { title: 'Main List' } },
      },
    });
  }

  async get(userId: string, id: string) {
    await this.access.assertMember(userId, id);
    return this.prisma.household.findUniqueOrThrow({
      where: { id },
      include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } },
    });
  }

  /** Adds an existing user to the household. Pending invites for unknown emails are out of scope. */
  async invite(userId: string, id: string, email: string) {
    await this.access.assertOwner(userId, id);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('No user with that email yet — ask them to sign up first');
    const exists = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId: user.id, householdId: id } },
    });
    if (exists) throw new ConflictException('Already a member');
    await this.prisma.householdMember.create({ data: { userId: user.id, householdId: id, role: 'MEMBER' } });
    return this.get(userId, id);
  }

  async removeMember(userId: string, id: string, memberUserId: string) {
    await this.access.assertOwner(userId, id);
    if (memberUserId === userId) throw new ConflictException('Owner cannot remove themselves');
    await this.prisma.householdMember.delete({
      where: { userId_householdId: { userId: memberUserId, householdId: id } },
    });
    return { ok: true };
  }
}

@Controller('households')
@UseGuards(JwtGuard)
export class HouseholdsController {
  constructor(private svc: HouseholdsService) {}

  @Get()
  mine(@CurrentUser() u: JwtUser) { return this.svc.mine(u.sub); }

  @Post()
  createHousehold(@CurrentUser() u: JwtUser, @Body(new ZodPipe(householdSchema)) dto: z.infer<typeof householdSchema>) {
    return this.svc.create(u.sub, dto.name);
  }

  @Get(':id')
  get(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.get(u.sub, id); }

  @Post(':id/invite')
  invite(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body(new ZodPipe(inviteSchema)) dto: z.infer<typeof inviteSchema>) {
    return this.svc.invite(u.sub, id, dto.email);
  }

  @Delete(':id/members/:userId')
  remove(@CurrentUser() u: JwtUser, @Param('id') id: string, @Param('userId') memberId: string) {
    return this.svc.removeMember(u.sub, id, memberId);
  }
}

@Module({ controllers: [HouseholdsController], providers: [HouseholdsService] })
export class HouseholdsModule {}
