# Ridgeline Roasters Online Store: Product Requirements

Version 0.3 (draft) - Prepared by the Ridgeline Roasters founding team. Ridgeline Roasters is a fictional small coffee roaster used as a SprintForge example.

## 1. Background

Ridgeline Roasters sells freshly roasted coffee at two farmers markets. About 40% of regular customers have asked to order online. Today, orders are taken by email and paid by bank transfer, which takes the owner around 6 hours per week.

## 2. Goals

- Let customers buy coffee online without emailing us.
- Cut manual order handling from about 6 hours per week to under 1 hour.
- Launch before the spring market season.

## 3. Users

- Shopper: a coffee lover who buys beans for home, usually on a phone.
- Owner (admin): manages products, stock and orders.

## 4. Features

### 4.1 Catalog

- Shoppers must be able to browse products by origin and roast level.
- Each product page shows name, origin, tasting notes, roast date, price per bag and stock status.
- Out-of-stock products stay visible but cannot be added to the cart.

### 4.2 Cart

- Shoppers must be able to add items to a cart, change quantities and remove items.
- The cart should be kept if the shopper leaves and comes back on the same device.

### 4.3 Checkout

- Shoppers pay online by card at checkout.
- Shoppers can enter one discount code per order.
- After payment the shopper receives an order confirmation email.

### 4.4 Subscriptions

- Nice to have: a monthly subscription that ships one bag every month.

### 4.5 Admin

- The owner must be able to add and edit products, set prices and update stock.
- The owner must be able to see new orders and mark them as shipped.
- The owner should be able to export orders to a spreadsheet.

## 5. Order statuses

| Status    | Meaning                         | Who sets it |
| --------- | ------------------------------- | ----------- |
| Paid      | Payment succeeded               | System      |
| Packed    | Bags are packed                 | Owner       |
| Shipped   | Handed to the courier           | Owner       |
| Cancelled | Order cancelled before shipping | Owner       |

## 6. Non-functional requirements

- Pages should load fast on mobile.
- The site must work on phones and desktops.
- Prices are shown in US dollars only.
- We also want to start selling to customers in Germany and France in the first release.

## 7. Out of scope

- A mobile app.
- Wholesale accounts for cafes.

## 8. Open points

- We have not chosen a payment provider yet.
- Shipping costs: flat rate or by weight? To be decided.
