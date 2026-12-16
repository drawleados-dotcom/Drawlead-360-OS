import { NotFoundException } from '@nestjs/common';
import { EventsService } from './events.service';

describe('website sign-up preview', () => {
  const goLiveAt = new Date('2026-12-04T02:30:00Z');
  const signup = {
    id: 'u1',
    firstName: 'Asha',
    lastName: '',
    phone: '9876543210',
    createdAt: new Date('2026-12-03T12:00:00Z'),
    ownedAccounts: [{ name: 'Asha Stores', businesses: [{ id: 'b1', industryKey: 'retail.grocery', settings: null }] }],
  };

  function setup(users: object[], schedule: Date | null = goLiveAt) {
    const findMany = jest.fn().mockResolvedValue(users);
    const prisma = {
      eventState: { findUnique: jest.fn().mockResolvedValue({ goLiveAt: schedule }) },
      user: { count: jest.fn().mockResolvedValue(users.length), findMany },
      industry: { findMany: jest.fn().mockResolvedValue([{ key: 'retail.grocery', label: 'Retail (Grocery)' }]) },
    };
    const audit = { log: jest.fn() };
    const auth = { sessionForUser: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }) };
    const service = new EventsService(prisma as any, auth as any, {} as any, audit as any, {} as any, {} as any);
    return { open: () => service.websitePreview('boss-2026', 'u1', 'admin', {} as any), findMany, audit, auth };
  }

  it("opens the sign-up's own workspace and records which admin did", async () => {
    const { open, findMany, audit } = setup([signup]);
    expect(await open()).toMatchObject({ accessToken: 'a', defaultBusinessId: 'b1', industryLabel: 'Retail (Grocery)' });
    expect(findMany.mock.calls[0][0].where).toMatchObject({ id: 'u1', isSuperAdmin: false, createdAt: { lt: goLiveAt } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ actorUserId: 'admin', entityId: 'u1' }));
  });

  it("gives no session for anyone not listed in Demo User's or without a workspace", async () => {
    for (const s of [setup([]), setup([signup], null), setup([{ ...signup, ownedAccounts: [] }])]) {
      await expect(s.open()).rejects.toThrow(NotFoundException);
      expect(s.auth.sessionForUser).not.toHaveBeenCalled();
    }
  });
});
