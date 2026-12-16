import { EventLeadSyncService } from './event-lead-sync.service';

describe('automatic registration lead sync', () => {
  afterEach(() => jest.useRealTimers());

  function setup(keySet = true) {
    const service = new EventLeadSyncService({} as any, {} as any);
    jest.spyOn(service as any, 'target').mockResolvedValue(keySet ? { url: 'https://example.test', key: 'test' } : null);
    const push = jest.spyOn(service, 'pushUnsent').mockResolvedValue({} as any);
    return { service, push };
  }

  it('catches up at startup and retries without opening Config', async () => {
    jest.useFakeTimers();
    const { service, push } = setup();
    service.onModuleInit();
    await jest.advanceTimersByTimeAsync(0);
    expect(push).toHaveBeenCalledWith('boss-2026');
    push.mockClear();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(push).toHaveBeenCalledWith('boss-2026');
    service.onModuleDestroy();
    push.mockClear();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps registrations pending until a key is configured', async () => {
    const { service, push } = setup(false);
    await service.syncPending();
    expect(push).not.toHaveBeenCalled();
  });

  it('does not overlap background sweeps', async () => {
    const { service, push } = setup();
    let finish!: () => void;
    push.mockImplementation(() => new Promise<any>((resolve) => { finish = () => resolve({}); }));
    const first = service.syncPending();
    await Promise.resolve();
    await service.syncPending();
    expect(push).toHaveBeenCalledTimes(1);
    finish();
    await first;
  });

  it('sends the registering host with each lead', () => {
    const service = new EventLeadSyncService({} as any, {} as any);
    const reg = { customerName: 'Ravi', phone: '9876543210', businessName: 'Ravi Builders', industryLabel: 'Construction',
      previewPath: '/event/boss2026-1001', accessKey: 'k', source: 'Harish', hostNo: 5 };
    expect((service as any).lead(reg)).toMatchObject({ phone: '+919876543210', registered_host: 'Harish', host_no: 5 });
    expect((service as any).lead({ ...reg, source: 'tablet', hostNo: null })).toMatchObject({ registered_host: '', host_no: '' });
  });
});
