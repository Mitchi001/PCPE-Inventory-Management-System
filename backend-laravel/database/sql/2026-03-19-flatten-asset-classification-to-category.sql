ALTER TABLE asset
  ADD COLUMN IF NOT EXISTS category_id INT(11) NULL AFTER asset_classification_id;

ALTER TABLE asset_batch
  ADD COLUMN IF NOT EXISTS category_id INT(11) NULL AFTER asset_classification_id;

ALTER TABLE asset
  MODIFY category_id INT(11) NULL;

ALTER TABLE asset_batch
  MODIFY category_id INT(11) NULL;

UPDATE asset a
LEFT JOIN asset_classification ac
  ON a.asset_classification_id = ac.asset_classification_id
LEFT JOIN standard_useful_life sul
  ON ac.standard_useful_life_id = sul.standard_useful_life_id
SET a.category_id = COALESCE(a.category_id, ac.category_id),
    a.actual_useful_life = COALESCE(a.actual_useful_life, sul.life_span)
WHERE a.asset_classification_id IS NOT NULL;

UPDATE asset_batch ab
LEFT JOIN asset_classification ac
  ON ab.asset_classification_id = ac.asset_classification_id
SET ab.category_id = COALESCE(ab.category_id, ac.category_id)
WHERE ab.asset_classification_id IS NOT NULL;

ALTER TABLE asset
  ADD INDEX idx_asset_category_id (category_id),
  ADD CONSTRAINT fk_asset_category_direct
    FOREIGN KEY (category_id) REFERENCES category(category_id)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE asset_batch
  ADD INDEX idx_asset_batch_category (category_id),
  ADD CONSTRAINT fk_asset_batch_category_direct
    FOREIGN KEY (category_id) REFERENCES category(category_id)
    ON DELETE SET NULL ON UPDATE CASCADE;
