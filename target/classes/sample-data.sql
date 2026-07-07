CREATE DATABASE IF NOT EXISTS analytics_db;
USE analytics_db;

CREATE TABLE IF NOT EXISTS sales_orders (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_date DATE NOT NULL,
    region VARCHAR(80) NOT NULL,
    category VARCHAR(80) NOT NULL,
    customer_segment VARCHAR(80) NOT NULL,
    revenue DECIMAL(12, 2) NOT NULL,
    quantity INT NOT NULL
);

INSERT INTO sales_orders (order_date, region, category, customer_segment, revenue, quantity) VALUES
('2026-01-03', 'North', 'Electronics', 'Enterprise', 18000.00, 42),
('2026-01-08', 'South', 'Furniture', 'Small Business', 7600.00, 18),
('2026-02-14', 'West', 'Electronics', 'Consumer', 12300.00, 31),
('2026-02-20', 'East', 'Office Supplies', 'Consumer', 2800.00, 70),
('2026-03-11', 'North', 'Furniture', 'Enterprise', 14400.00, 22),
('2026-03-27', 'West', 'Office Supplies', 'Small Business', 3900.00, 95);
