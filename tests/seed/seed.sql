-- Synthetic catalog. Safe to run again.
INSERT INTO catalog.product (id, sku, name, category, price_minor, currency, available) VALUES
  ('0192f000-0000-7000-8000-000000000001', 'KIT-001', 'Stoneware mug',       'kitchen', 1200, 'USD', 500),
  ('0192f000-0000-7000-8000-000000000002', 'KIT-002', 'Pour-over kettle',    'kitchen', 4900, 'USD', 80),
  ('0192f000-0000-7000-8000-000000000003', 'KIT-003', 'Oak serving board',   'kitchen', 3500, 'USD', 60),
  ('0192f000-0000-7000-8000-000000000004', 'KIT-004', 'Last-one teapot',     'kitchen', 5200, 'USD', 1),
  ('0192f000-0000-7000-8000-000000000005', 'OFF-001', 'Dotted notebook',     'office',   900, 'USD', 900),
  ('0192f000-0000-7000-8000-000000000006', 'OFF-002', 'Brass pen',           'office',  2400, 'USD', 200),
  ('0192f000-0000-7000-8000-000000000007', 'OFF-003', 'Desk lamp',           'office',  6800, 'USD', 40),
  ('0192f000-0000-7000-8000-000000000008', 'OFF-004', 'Felt desk mat',       'office',  3100, 'USD', 0),
  ('0192f000-0000-7000-8000-000000000009', 'OUT-001', 'Enamel camp cup',     'outdoor', 1100, 'USD', 300),
  ('0192f000-0000-7000-8000-00000000000a', 'OUT-002', 'Canvas day pack',     'outdoor', 7400, 'USD', 50),
  ('0192f000-0000-7000-8000-00000000000b', 'OUT-003', 'Wool picnic blanket', 'outdoor', 5600, 'USD', 70),
  ('0192f000-0000-7000-8000-00000000000c', 'OUT-004', 'Steel water bottle',  'outdoor', 2200, 'USD', 400)
ON CONFLICT (id) DO NOTHING;
