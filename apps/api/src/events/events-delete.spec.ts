import { EventsService } from './events.service';

describe('permanent registration deletion', () => {
  it('deletes a live registration and clears its active queue slot without deleting the workspace', async () => {
    const remove = jest.fn().mockResolvedValue({});
    const tx = { eventRegistration: { delete: remove } };
    const prisma = { $transaction: (fn: any) => fn(tx) };
    const admin = { deleteUser: jest.fn() };
    const service = new EventsService(prisma as any, {} as any, {} as any, {} as any, {} as any, admin as any);
    jest.spyOn(service as any, 'findByCode').mockResolvedValue({ id: 'reg', isDemo: false, userId: 'user', user: { email: 'test@event.drawlead.invalid' } });
    jest.spyOn(service as any, 'lock').mockResolvedValue({ activeRegistrationId: 'reg' });
    const clear = jest.spyOn(service as any, 'setActive').mockResolvedValue(undefined);
    await service.deleteRegistration('boss-2026', 'BOSS-0001', 'admin');
    expect(remove).toHaveBeenCalledWith({ where: { id: 'reg' } });
    expect(clear).toHaveBeenCalledWith(tx, 'boss-2026', null);
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });
});
