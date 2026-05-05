## 1. Core Features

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

## 2. MVP Development Roadmap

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
