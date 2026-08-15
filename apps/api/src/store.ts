import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import type {
  AuthenticatedIdentity, Category, NewTimeEntry, OrganisationInstallation, TimeEntry, TimeStore
} from "./types.js";

interface EntryRow {
  id: string;
  entry_date: string;
  minutes: number;
  category_id: string;
  category_name: string;
  project_id: string;
  project_name: string;
  work_item_id: string;
  work_item_title: string;
  note: string | null;
  user_display_name: string;
  created_at: Date;
}

function mapEntry(row: EntryRow): TimeEntry {
  return {
    id: row.id,
    entryDate: row.entry_date,
    minutes: row.minutes,
    categoryId: row.category_id,
    categoryName: row.category_name,
    projectId: row.project_id,
    projectName: row.project_name,
    workItemId: Number(row.work_item_id),
    workItemTitle: row.work_item_title,
    note: row.note,
    userDisplayName: row.user_display_name,
    createdAt: row.created_at.toISOString()
  };
}

export class PostgresTimeStore implements TimeStore {
  readonly #pool: Pool;

  constructor(connectionString: string) {
    this.#pool = new Pool({ connectionString });
  }

  async findOrganisation(organisationId: string): Promise<OrganisationInstallation | null> {
    const result = await this.#pool.query<{ id: string; base_url: string }>(`
      SELECT id, base_url FROM organisations WHERE id = $1
    `, [organisationId]);
    const row = result.rows[0];
    return row ? { id: row.id, baseUrl: row.base_url } : null;
  }

  async upsertUser(identity: AuthenticatedIdentity): Promise<void> {
    await this.#pool.query(`
      INSERT INTO organisation_users (organisation_id, user_id, user_display_name)
      VALUES ($1, $2, $3)
      ON CONFLICT (organisation_id, user_id)
      DO UPDATE SET user_display_name = EXCLUDED.user_display_name
    `, [identity.organisationId, identity.userId, identity.userDisplayName]);
  }

  async listCategories(identity: AuthenticatedIdentity): Promise<Category[]> {
    const result = await this.#pool.query<{
      id: string; name: string; capitalisable: boolean
    }>(`
      SELECT id, name, capitalisable
      FROM time_categories
      WHERE organisation_id = $1 AND active = true
      ORDER BY created_at, id
    `, [identity.organisationId]);
    return result.rows;
  }

  async createEntry(identity: AuthenticatedIdentity, entry: NewTimeEntry): Promise<TimeEntry> {
    const result = await this.#pool.query<EntryRow>(`
      WITH inserted AS (
        INSERT INTO time_entries (
          organisation_id, id, user_id, user_display_name, project_id, project_name,
          work_item_id, work_item_title, entry_date, minutes, category_id, note
        )
        SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, c.id, $12
        FROM time_categories c
        WHERE c.organisation_id = $1 AND c.id = $11 AND c.active = true
        RETURNING *
      )
      SELECT i.id, i.entry_date::text, i.minutes, i.category_id, c.name AS category_name,
        i.project_id::text, i.project_name, i.work_item_id::text, i.work_item_title,
        i.note, i.user_display_name, i.created_at
      FROM inserted i
      JOIN time_categories c
        ON c.organisation_id = i.organisation_id AND c.id = i.category_id
    `, [
      identity.organisationId, randomUUID(), identity.userId, identity.userDisplayName,
      entry.projectId, entry.projectName, entry.workItemId, entry.workItemTitle,
      entry.entryDate, entry.minutes, entry.categoryId, entry.note
    ]);
    const row = result.rows[0];
    if (!row) throw new InvalidCategoryError();
    return mapEntry(row);
  }

  async listEntries(identity: AuthenticatedIdentity, month: string): Promise<TimeEntry[]> {
    const result = await this.#pool.query<EntryRow>(`
      SELECT e.id, e.entry_date::text, e.minutes, e.category_id, c.name AS category_name,
        e.project_id::text, e.project_name, e.work_item_id::text, e.work_item_title,
        e.note, e.user_display_name, e.created_at
      FROM time_entries e
      JOIN time_categories c
        ON c.organisation_id = e.organisation_id AND c.id = e.category_id
      WHERE e.organisation_id = $1
        AND e.user_id = $2
        AND e.entry_date >= $3::date
        AND e.entry_date < ($3::date + interval '1 month')
      ORDER BY e.entry_date DESC, e.created_at DESC
    `, [identity.organisationId, identity.userId, `${month}-01`]);
    return result.rows.map(mapEntry);
  }

  async close(): Promise<void> {
    await this.#pool.end();
  }
}

export class InvalidCategoryError extends Error {}
