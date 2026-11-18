CREATE TABLE IF NOT EXISTS page_translation_snapshots (
  page_id INT NOT NULL PRIMARY KEY,
  source_snapshot JSON NOT NULL,
  FOREIGN KEY (page_id) REFERENCES pages (id) ON DELETE CASCADE
) ENGINE=InnoDB;
