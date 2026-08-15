CREATE TABLE organisations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  base_url text NOT NULL UNIQUE CHECK (
    base_url ~ '^https://([A-Za-z0-9-]+\.visualstudio\.com|dev\.azure\.com/[A-Za-z0-9._-]+)$'
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE time_categories (
  organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL,
  capitalisable boolean NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, id),
  UNIQUE (organisation_id, name)
);

CREATE TABLE organisation_users (
  organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  user_display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, user_id)
);

CREATE TABLE time_entries (
  organisation_id uuid NOT NULL,
  id uuid NOT NULL,
  user_id text NOT NULL,
  user_display_name text NOT NULL,
  project_id uuid NOT NULL,
  project_name text NOT NULL,
  work_item_id bigint NOT NULL CHECK (work_item_id > 0),
  work_item_title text NOT NULL,
  entry_date date NOT NULL,
  minutes integer NOT NULL CHECK (minutes > 0 AND minutes <= 1440),
  category_id uuid NOT NULL,
  note text CHECK (note IS NULL OR length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organisation_id, id),
  FOREIGN KEY (organisation_id, category_id)
    REFERENCES time_categories(organisation_id, id),
  FOREIGN KEY (organisation_id, user_id)
    REFERENCES organisation_users(organisation_id, user_id)
);

CREATE INDEX time_entries_owner_date
  ON time_entries (organisation_id, user_id, entry_date DESC, created_at DESC);

CREATE FUNCTION seed_mvp_time_categories() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO time_categories (organisation_id, id, name, capitalisable) VALUES
    (NEW.id, '00000000-0000-4000-8000-000000000001', 'Capitalisable Development', true),
    (NEW.id, '00000000-0000-4000-8000-000000000002', 'Non-capitalisable Development', false),
    (NEW.id, '00000000-0000-4000-8000-000000000003', 'Support / Maintenance', false),
    (NEW.id, '00000000-0000-4000-8000-000000000004', 'Meetings / Admin', false),
    (NEW.id, '00000000-0000-4000-8000-000000000005', 'Other', false);
  RETURN NEW;
END;
$$;

CREATE TRIGGER organisations_seed_mvp_categories
AFTER INSERT ON organisations
FOR EACH ROW EXECUTE FUNCTION seed_mvp_time_categories();
