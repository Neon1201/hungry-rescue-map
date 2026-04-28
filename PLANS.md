## 1. Project Overview

The goal of this project is to develop a website that allows users to view how busy nearby restaurants are in real time, and predict:

- How long they would need to wait if they place an order now
- How many orders are currently ahead of them

### Core Outputs

- Nearby restaurant search
- Current busyness level: Low / Medium / High
- Estimated wait time: e.g., 15–25 minutes
- Estimated number of orders ahead: e.g., 4–8 orders
- Recommended ordering time: e.g., “Faster if you order in 20 minutes”

---

## 2. Wait Time Prediction

The system can use the following signals:

- Current time
- Day of the week
- Whether it is peak meal time
- Weather conditions
- Traffic conditions
- Restaurant type
- Real user-reported wait times

---

## 3. Core Features

#### Nearby Restaurant Map

When users open the website and allow location access, the system displays nearby restaurants.

Each restaurant card shows:

- Restaurant name
- Distance
- Open/closed status
- Current busyness level
- Estimated wait time
- Estimated number of orders ahead
- Data last updated time

#### Restaurant Detail Page

The detail page includes:

- Popular hours curve for the day
- Current wait time prediction
- Predicted wait time for the next 1–2 hours
- Influencing factors such as weather, traffic, and meal times

---

## 4. MVP Development Roadmap

### Week 1

- Define test city and scope
- Integrate Google Places API
- Fetch nearby restaurants
- Create `restaurants` table
- Build basic map page

### Week 2

- Integrate weather API
- Integrate busyness / popular times data
- Create `restaurant_signals` table
- Build initial rule-based model

### Week 3

- Display wait time predictions
- Display estimated number of orders ahead
- Add confidence scoring
- Build restaurant detail page

### Week 4

- Add user feedback system
- Store actual wait times
- Analyze prediction errors
- Adjust rule-based model
