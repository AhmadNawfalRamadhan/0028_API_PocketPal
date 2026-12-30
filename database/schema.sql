-- Skema PocketPal (SRS Bab 6.1 dan 6.3): InnoDB, utf8mb4, waktu disimpan dalam UTC

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(20)  NOT NULL,
  email         VARCHAR(120) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role          ENUM('USER','ADMIN') NOT NULL DEFAULT 'USER',
  coins         INT NOT NULL DEFAULT 100,
  adopt_count    INT UNSIGNED NOT NULL DEFAULT 0,
  activity_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  family_id  CHAR(32) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked    TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_rt_hash (token_hash),
  KEY idx_rt_user (user_id),
  KEY idx_rt_family (family_id),
  CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS species (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(40)  NOT NULL,
  description     VARCHAR(255) NOT NULL DEFAULT '',
  adopt_price     INT NOT NULL DEFAULT 0,
  base_hunger     TINYINT UNSIGNED NOT NULL DEFAULT 80,
  base_happiness  TINYINT UNSIGNED NOT NULL DEFAULT 80,
  base_cleanliness TINYINT UNSIGNED NOT NULL DEFAULT 80,
  base_energy     TINYINT UNSIGNED NOT NULL DEFAULT 80,
  image_url       VARCHAR(255) NULL,
  created_at      DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_species_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pets (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  species_id   INT UNSIGNED NOT NULL,
  name         VARCHAR(20) NOT NULL,
  level        INT NOT NULL DEFAULT 1,
  xp           INT NOT NULL DEFAULT 0,
  hunger       TINYINT UNSIGNED NOT NULL DEFAULT 80,
  happiness    TINYINT UNSIGNED NOT NULL DEFAULT 80,
  cleanliness  TINYINT UNSIGNED NOT NULL DEFAULT 80,
  energy       TINYINT UNSIGNED NOT NULL DEFAULT 80,
  sleep_until  DATETIME NULL,
  last_updated DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  adopted_at   DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY idx_pets_user (user_id),
  KEY idx_pets_name (name),
  CONSTRAINT fk_pets_user    FOREIGN KEY (user_id)    REFERENCES users(id)   ON DELETE CASCADE,
  CONSTRAINT fk_pets_species FOREIGN KEY (species_id) REFERENCES species(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS items (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name             VARCHAR(60) NOT NULL,
  category         ENUM('FOOD','TOY','HYGIENE','SPECIAL') NOT NULL,
  price            INT NOT NULL DEFAULT 0,
  description      VARCHAR(255) NOT NULL DEFAULT '',
  effect_hunger    SMALLINT NOT NULL DEFAULT 0,
  effect_happiness SMALLINT NOT NULL DEFAULT 0,
  effect_cleanliness SMALLINT NOT NULL DEFAULT 0,
  effect_energy    SMALLINT NOT NULL DEFAULT 0,
  image_url        VARCHAR(255) NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_items_name (name),
  KEY idx_items_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_items (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  item_id    INT UNSIGNED NOT NULL,
  quantity   INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_inventory_user_item (user_id, item_id),
  CONSTRAINT fk_inv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activities (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pet_id            INT UNSIGNED NOT NULL,
  item_id           INT UNSIGNED NULL,
  type              ENUM('FEED','CLEAN','SLEEP','PLAY') NOT NULL,
  note              VARCHAR(140) NULL,
  delta_hunger      SMALLINT NOT NULL DEFAULT 0,
  delta_happiness   SMALLINT NOT NULL DEFAULT 0,
  delta_cleanliness SMALLINT NOT NULL DEFAULT 0,
  delta_energy      SMALLINT NOT NULL DEFAULT 0,
  xp_gained         INT NOT NULL DEFAULT 0,
  created_at        DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY idx_act_pet (pet_id),
  KEY idx_act_created (created_at),
  CONSTRAINT fk_act_pet  FOREIGN KEY (pet_id)  REFERENCES pets(id)  ON DELETE CASCADE,
  CONSTRAINT fk_act_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rewards (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(60) NOT NULL,
  description     VARCHAR(255) NOT NULL DEFAULT '',
  condition_type  ENUM('PET_LEVEL','ADOPT_COUNT','ACTIVITY_COUNT') NOT NULL,
  condition_value INT NOT NULL,
  reward_coins    INT NOT NULL DEFAULT 0,
  reward_item_id  INT UNSIGNED NULL,
  reward_item_qty INT NOT NULL DEFAULT 0,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  created_at      DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_rewards_name (name),
  CONSTRAINT fk_rwd_item FOREIGN KEY (reward_item_id) REFERENCES items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_rewards (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  reward_id  INT UNSIGNED NOT NULL,
  claimed_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_user_reward (user_id, reward_id),
  CONSTRAINT fk_ur_user   FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
  CONSTRAINT fk_ur_reward FOREIGN KEY (reward_id) REFERENCES rewards(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;