import { EventsService } from './events.service';

describe('registrations list', () => {
  const goLiveAt = new Date('2026-12-04T02:30:00Z');

  async function whereFor(query: object, schedule: Date | null = goLiveAt) {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      eventRegistration: { count: jest.fn().mockResolvedValue(0), findMany },
      eventState: { findUnique: jest.fn().mockResolvedValue({ goLiveAt: schedule }) },
    };
    const service = new EventsService(prisma as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await service.list('boss-2026', query);
    return findMany.mock.calls[0][0].where;
  }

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
});
