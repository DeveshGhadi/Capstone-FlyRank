# FlyRank

A full-stack capstone web application built for the FlyRank AI Frontend Engineering Internship, with a focus on modern frontend development, clean UI, and RESTful API integration.

## About

FlyRank is the capstone project for the Frontend AI Engineering Internship at FlyRank AI. The application demonstrates end-to-end web development skills—from responsive React interfaces to a Node.js/Express backend and MongoDB persistence.

This repository is actively under development. Setup instructions and feature documentation will expand as the project scaffold is implemented.

## Features

- Responsive React UI built with functional components
- Styled with Tailwind CSS for consistent, maintainable layouts
- RESTful API powered by Node.js and Express
- MongoDB for persistent data storage
- ESLint-enforced code quality and Conventional Commits for version history

> Feature list will be updated with user-facing capabilities as development progresses.

## Tech Stack

| Layer    | Technologies              |
| -------- | ------------------------- |
| Frontend | React, Tailwind CSS       |
| Backend  | Node.js, Express          |
| Database | MongoDB                   |
| Tooling  | ESLint, Git               |

## Project Structure

```
Capstone-FlyRank/
├── client/          # React frontend (planned)
├── server/          # Express API (planned)
├── .env             # Environment variables (not committed)
├── .gitignore
├── CLAUDE.md        # AI assistant and coding conventions
├── LICENSE
└── README.md
```

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- [MongoDB](https://www.mongodb.com/) (local instance or [MongoDB Atlas](https://www.mongodb.com/atlas))
- npm (included with Node.js) or [yarn](https://yarnpkg.com/)
- Git

### Installation

```bash
git clone https://github.com/DeveshGhadi/Capstone-FlyRank.git
cd Capstone-FlyRank
```

Detailed install and run steps will be added once the `client/` and `server/` directories are scaffolded. Expected workflow:

```bash
# Frontend (planned)
cd client
npm install
npm run dev

# Backend (planned)
cd server
npm install
npm run dev
```

### Environment Variables

Create a `.env` file in the project root (or in `server/` once structured). Do not commit this file—it is listed in `.gitignore`.

| Variable      | Description                          | Example                          |
| ------------- | ------------------------------------ | -------------------------------- |
| `MONGODB_URI` | MongoDB connection string            | `mongodb://localhost:27017/flyrank` |
| `PORT`        | Express server port                  | `5000`                           |
| `NODE_ENV`    | Runtime environment                  | `development`                    |

Additional variables will be documented as the application grows.

## Project Goals

- Deliver a production-style React UI with accessible, responsive layouts
- Implement RESTful APIs following conventional HTTP semantics
- Integrate MongoDB for persistent data storage
- Write clean, maintainable JavaScript (ES6+) with async/await
- Follow consistent coding standards (ESLint, meaningful naming, small functions)
- Maintain a clear Git history using Conventional Commits

## Development Conventions

Coding style and assistant guidelines are documented in [CLAUDE.md](CLAUDE.md), including:

- Functional React components
- Tailwind CSS for styling
- REST API design patterns
- ESLint formatting and Conventional Commits

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE) for details.

## Author

**Devesh Ghadigaonkar**  
Frontend AI Engineering Internship Capstone · FlyRank AI · 2026