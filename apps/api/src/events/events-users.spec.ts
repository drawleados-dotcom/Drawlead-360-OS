import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AdminDirectoryService } from '../admin/admin-directory.service';
import { UserListQuery } from '../admin/admin.dto';

/** The website users shown in BOSS Events' Registrations and Demo User's. */
describe('users list for BOSS Events', () => {
  async function whereFor(query: object) {
    const dto = plainToInstance(UserListQuery, query);
    expect(validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = { user: { count, findMany: jest.fn().mockResolvedValue([]) } };
    await new AdminDirectoryService(prisma as any, {} as any).listUsers(dto);
    return count.mock.calls[0][0].where;
  }

  it('leaves the Users page as it was', async () => {
    expect(await whereFor({})).toEqual({ isSuperAdmin: false });
  });

  it('lists people without an event registration, up to go-live for demo users', async () => {
    expect(await whereFor({ noEvent: 'true' })).toEqual({ isSuperAdmin: false, eventRegistrations: { none: {} } });
    const where = await whereFor({ noEvent: 'true', createdBefore: '2026-12-04T02:30:00.000Z' });
    expect(where.createdAt).toEqual({ lt: new Date('2026-12-04T02:30:00.000Z') });
  });
});
