-- Users table (synchronized from user service)
CREATE TABLE notification.users (
  id UUID PRIMARY KEY,
  email VARCHAR(255),
  phone_number VARCHAR(20),
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_email ON notification.users(email) WHERE email IS NOT NULL;
