# D3 Analytics Dashboard

Spring Boot MVC application that reads MySQL metadata, lets a user select tables and columns, builds aggregate SQL dynamically, and renders interactive D3.js dashboards.

## Features

- Lists available MySQL tables on startup.
- Reads column metadata for a selected table.
- Supports dimensions, measures, aggregations, filters, and result limits.
- Returns aggregated JSON through a Spring REST API.
- Renders bar, line, and pie charts with D3.js.
- Supports click drill-down, CSV export, and saved dashboard configurations.

## Requirements

- Java 21
- Maven 3.9+
- MySQL 8+

## Configure MySQL

Edit `src/main/resources/application.properties`:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/analytics_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC
spring.datasource.username=root
spring.datasource.password=root
```

Create the database and optional sample table:

```sql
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
```

The app creates a `saved_dashboards` table automatically for saved dashboard definitions.

## Run

```bash
mvn spring-boot:run
```

Open [http://localhost:8080](http://localhost:8080).

## API

- `GET /api/tables`
- `GET /api/tables/{tableName}/columns`
- `POST /api/query`
- `GET /api/dashboards`
- `POST /api/dashboards`
- `DELETE /api/dashboards/{id}`

Example query body:

```json
{
  "table": "sales_orders",
  "dimensions": ["region"],
  "measure": "revenue",
  "aggregation": "SUM",
  "filters": [
    {"column": "category", "operator": "EQ", "value": "Electronics"}
  ],
  "limit": 100
}
```
