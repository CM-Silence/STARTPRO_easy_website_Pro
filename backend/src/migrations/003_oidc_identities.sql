-- Keep users.keycloak_id intact for deployments that still have old workers.
-- Binary identifiers preserve OIDC's case-sensitive issuer and subject semantics.
CREATE TABLE IF NOT EXISTS oidc_identities (
  user_id INT NOT NULL PRIMARY KEY,
  issuer VARBINARY(1024) NOT NULL,
  subject VARBINARY(255) NOT NULL,
  UNIQUE KEY uq_oidc_identity (issuer, subject),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Older installations may not have enabled the optional Keycloak schema yet.
SET @oidc_schema_ready =
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND
     ((TABLE_NAME = 'auth_methods' AND COLUMN_NAME = 'config')
       OR (TABLE_NAME = 'users' AND COLUMN_NAME = 'keycloak_id'))) = 2;

-- Seed only unambiguous mappings. Include disabled methods to avoid incorrectly
-- attributing their existing accounts to another realm.
SET @oidc_copy_sql = IF(@oidc_schema_ready,
  'INSERT INTO oidc_identities (user_id, issuer, subject)
   SELECT u.id, source.issuer, BINARY u.keycloak_id
   FROM users u
   CROSS JOIN (
     SELECT MIN(BINARY JSON_UNQUOTE(JSON_EXTRACT(config, ''$.issuer''))) AS issuer
     FROM auth_methods WHERE method_key <> ''local''
     HAVING COUNT(DISTINCT BINARY JSON_UNQUOTE(JSON_EXTRACT(config, ''$.issuer''))) = 1
        AND COUNT(*) = COUNT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(config, ''$.issuer'')), ''''))
   ) source
   LEFT JOIN oidc_identities i ON i.user_id = u.id
   WHERE u.keycloak_id IS NOT NULL AND u.keycloak_id <> '''' AND i.user_id IS NULL',
  'SELECT 1');
PREPARE oidc_copy FROM @oidc_copy_sql;
EXECUTE oidc_copy;
DEALLOCATE PREPARE oidc_copy;
