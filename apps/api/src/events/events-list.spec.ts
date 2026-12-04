import { EventsService } from './events.service';

describe('registrations list', () => {
  const goLiveAt = new Date('2026-12-04T02:30:00Z');

  async function run(query: object, schedule: Date | null = goLiveAt, regs: object[] = [], users: object[] = []) {
    const findMany = jest.fn().mockResolvedValue(regs);
    const findUsers = jest.fn().mockResolvedValue(users);
    const groupBy = jest.fn().mockResolvedValue([{ hostNo: 5, _count: { _all: 180 } }, { hostNo: null, _count: { _all: 2 } }]);
    const prisma = {
      eventRegistration: { count: jest.fn().mockResolvedValue(regs.length), findMany, groupBy },
      eventState: { findUnique: jest.fn().mockResolvedValue({ goLiveAt: schedule }) },
      user: { count: jest.fn().mockResolvedValue(users.length), findMany: findUsers },
      industry: { findMany: jest.fn().mockResolvedValue([{ key: 'retail.grocery', label: 'Retail (Grocery)' }]) },
    };
    const service = new EventsService(prisma as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.list('boss-2026', query);
    return { result, findMany, findUsers, groupBy };
  }

  const whereFor = async (query: object, schedule?: Date | null) =>
    (await run(query, schedule)).findMany.mock.calls[0][0].where;

  it('filters by host but still counts every host', async () => {
    const { result, findMany, groupBy } = await run({ host: '5' });
    expect(findMany.mock.calls[0][0].where.hostNo).toBe(5);
    expect(groupBy.mock.calls[0][0].where).not.toHaveProperty('hostNo');
    expect(result.hosts[4]).toEqual({ no: 5, name: 'Harish', count: 180 });
    expect(result.noHostCount).toBe(2);
    expect((await whereFor({ host: '0' })).hostNo).toBeNull();
  });

  it('leaves website sign-ups out of the list of one host but counts them under No host', async () => {
    const user = { id: 'u', firstName: 'A', lastName: '', phone: null, createdAt: new Date('2026-12-03T10:00:00Z'), ownedAccounts: [] };
    const own = (await run({ demo: 'true', host: '5' }, goLiveAt, [], [user])).result;
    expect([own.total, own.rows.length, own.noHostCount]).toEqual([0, 0, 3]);
    expect((await run({ demo: 'true', host: '0' }, goLiveAt, [], [user])).result.rows).toHaveLength(1);
  });

  it('lists only registrations from go-live on in Registrations', async () => {
    const beforeGoLive = { OR: [{ isDemo: true }, { submittedAt: { lt: goLiveAt } }] };
    expect(await whereFor({})).toEqual({ eventKey: 'boss-2026', NOT: beforeGoLive });
    expect((await whereFor({}, null)).NOT).toEqual({ OR: [{ isDemo: true }] });
  });

  it("lists everyone registered before go-live in Demo User's, even before the schedule was saved", async () => {
    expect((await whereFor({ demo: 'true' })).AND).toEqual({ OR: [{ isDemo: true }, { submittedAt: { lt: goLiveAt } }] });
    expect((await whereFor({ demo: 'true' }, null)).AND).toEqual({ OR: [{ isDemo: true }] });
  });

  it('keeps the go-live filter when searching, and finds both numberings', async () => {
    const where = await whereFor({ demo: 'true', q: '2' });
    expect(where.AND).toBeDefined();
    expect(where.OR[0]).toEqual({ code: { in: ['BOSS-0002', 'DEMO-0002'] } });
    expect((await whereFor({ q: 'DEMO-2' })).OR[0].code.in).toContain('DEMO-0002');
  });

  it("puts Start to Build sign-ups in Demo User's, newest first with the tablet registrations", async () => {
    const reg = (id: string, at: string) => ({ id, previewPath: '/event/x', accessKey: 'k', waNumber: null, submittedAt: new Date(at) });
    const user = {
      id: 'website',
      firstName: 'Asha',
      lastName: '',
      phone: '9876543210',
      createdAt: new Date('2026-12-03T12:00:00Z'),
      ownedAccounts: [{ name: 'Asha Stores', businesses: [{ industryKey: 'retail.grocery', settings: null }] }],
    };
    const regs = [reg('new', '2026-12-03T13:00:00Z'), reg('old', '2026-12-03T11:00:00Z')];

    const { result } = await run({ demo: 'true' }, goLiveAt, regs, [user]);
    expect(result.total).toBe(3);
    expect(result.rows.map((r) => r.id)).toEqual(['new', 'website', 'old']);
    expect(result.rows[1]).toMatchObject({ website: true, customerName: 'Asha', businessName: 'Asha Stores', industryLabel: 'Retail (Grocery)' });

    const second = await run({ demo: 'true', page: 2, pageSize: 2 }, goLiveAt, regs, [user]);
    expect(second.result.rows.map((r) => r.id)).toEqual(['old']);
  });

  it('leaves website sign-ups out of Registrations, queue filters and an unscheduled event', async () => {
    expect((await run({})).findUsers).not.toHaveBeenCalled();
    expect((await run({ demo: 'true', status: 'WAITING' })).findUsers).not.toHaveBeenCalled();
    expect((await run({ demo: 'true' }, null)).findUsers).not.toHaveBeenCalled();
  });
});
