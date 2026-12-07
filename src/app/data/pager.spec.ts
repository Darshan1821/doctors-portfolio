import { Pager } from './pager';

interface Row {
  id: string;
  createdAt?: Date;
}

const rows: Row[] = Array.from({ length: 5 }, (_, i) => ({
  id: `r${i}`,
  createdAt: new Date(2026, 0, 10 - i),
}));

describe('Pager', () => {
  it('reads a page at a time from the last row and stops on a short page', async () => {
    const calls: (Date | undefined)[] = [];
    const pager = new Pager<Row>(async (after, size) => {
      calls.push(after);
      const from = after ? rows.findIndex((r) => r.createdAt === after) + 1 : 0;
      return rows.slice(from, from + size);
    }, 2);

    pager.start();
    pager.start(); // no second read
    await vi.waitFor(() => expect(pager.items().length).toBe(2));
    await pager.more();
    await pager.more();
    expect(pager.items().map((r) => r.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(pager.done()).toBe(true);
    await pager.more();
    expect(calls).toEqual([undefined, rows[1].createdAt, rows[3].createdAt]);
  });

  it('patches a row without reading again and keeps errors for retry', async () => {
    let fail = true;
    const pager = new Pager<Row & { status?: string }>(async () => {
      if (fail) throw new Error('offline');
      return [{ id: 'a', status: 'new' }];
    });
    await pager.more();
    expect(pager.error()).toBeTruthy();
    fail = false;
    await pager.more();
    pager.patch('a', { status: 'done' });
    expect(pager.items()).toEqual([{ id: 'a', status: 'done' }]);
  });
});
