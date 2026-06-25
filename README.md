# Smart Inventory App

A full-stack smart inventory management application with a React frontend and a Node.js/Express backend connected to MongoDB.

## Project Structure

- `backend/` - Express API, MongoDB connection, authentication, products, stock, movements, and analytics routes
- `frontend/` - React UI for login, registration, dashboard, products, stock, and analytics

## Requirements

- Node.js
- MongoDB running locally on `mongodb://localhost:27017/`

## Run Locally

### 1) Start the backend

```bash
cd backend
npm install
npm start
```

The backend runs on:

- `http://localhost:5001`

### 2) Start the frontend

```bash
cd frontend
npm install
npm start
```

The frontend runs on:

- `http://localhost:3000`

## Configuration

The frontend API base URL is configured in:

- `frontend/src/api/api.js`

The backend listens on port `5001` to avoid conflicts with the Windows HTTP service on port `5000`.

## Features

- User registration and login
- JWT-based authentication
- Product management
- Stock tracking
- Movements history
- Low stock and expiry notifications
- Waste analytics

## Notes

- If MongoDB is not running, the backend will fail to connect.
- If port `3000` is already in use, React will prompt for another port.
- If you want both apps to use different ports, update the backend `app.listen(...)` value and the frontend API base URL together.
