// eslint-disable-next-line import-x/no-unresolved
import { DurableObject } from 'cloudflare:workers';

export type OtpEntry = {
  code: string;
  expiresAt: number;
  receivedAt: number;
  sender: string;
};

export class EmailInbox extends DurableObject {
  async ingest(entry: OtpEntry) {
    const now = Date.now();
    const existing = (await this.ctx.storage.get<OtpEntry[]>('codes')) ?? [];
    const merged = existing.concat([entry]).filter((e) => e.expiresAt > now);
    merged.sort((a, b) => b.receivedAt - a.receivedAt);
    await this.ctx.storage.put('codes', merged);
    await this.setNextAlarm(merged);
  }

  async read(): Promise<OtpEntry[]> {
    const now = Date.now();
    const existing = (await this.ctx.storage.get<OtpEntry[]>('codes')) ?? [];
    const fresh = existing.filter((e) => e.expiresAt > now);

    if (fresh.length !== existing.length) {
      await this.ctx.storage.put('codes', fresh);
    }

    return fresh;
  }

  async readMostRecent(sender?: string): Promise<OtpEntry | null> {
    const now = Date.now();
    const existing = (await this.ctx.storage.get<OtpEntry[]>('codes')) ?? [];

    // purge expired
    const fresh = existing.filter((e) => e.expiresAt > now);
    if (fresh.length !== existing.length) {
      await this.ctx.storage.put('codes', fresh);
    }

    let candidates = fresh;

    if (sender) {
      const suffix = sender.toLowerCase();
      candidates = candidates.filter((e) => e.sender.toLowerCase().endsWith(suffix));
    }

    // already sorted by receivedAt desc, but be explicit
    candidates.sort((a, b) => b.receivedAt - a.receivedAt);

    const picked = candidates[0] ?? null;

    if (picked) {
      const remaining = fresh.filter((e) => e !== picked);
      if (remaining.length === 0) {
        await this.ctx.storage.delete('codes');
        await this.ctx.storage.deleteAlarm();
      } else {
        await this.ctx.storage.put('codes', remaining);
        await this.setNextAlarm(remaining);
      }
    }

    return picked;
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    const existing = (await this.ctx.storage.get<OtpEntry[]>('codes')) ?? [];
    const fresh = existing.filter((e) => e.expiresAt > now);

    if (fresh.length === 0) {
      await this.ctx.storage.delete('codes');
      await this.ctx.storage.deleteAlarm();
      return;
    }

    await this.ctx.storage.put('codes', fresh);
    await this.setNextAlarm(fresh);
  }

  private async setNextAlarm(codes: OtpEntry[]): Promise<void> {
    const [code] = codes;
    if (!code) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    let next = code.expiresAt;
    for (const c of codes) {
      if (c.expiresAt < next) {
        next = c.expiresAt;
      }
    }
    await this.ctx.storage.setAlarm(next);
  }
}
