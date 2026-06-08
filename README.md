# Lyst Full Stack Code Review Task

## Exercise Instructions

This repository contains a full stack app with a Django backend and a React frontend. The `main` branch contains the basic setup and architecture.

Your task is to review the code in the `feature/retailer-search` branch on this repository.

Imagine an engineer has built the code on this branch to implement a retailer search feature based on the following acceptance criteria:
- Users should be able to search for retailers by name and see whether each result is a monobrand or multibrand* retailer.
- The search should match retailers whose names start with the search query, e.g. searching "ad" should return "Adidas" but not "Wolf & Badger"
- The feature should look like this design:

![Retailer Search design](retailer-search-design.png)

###### *A monobrand retailer is a retailer that sells only one brand, e.g. Gucci only sells Gucci products. A multibrand retailer is a retailer that sells multiple brands, e.g. Harrods can sell Gucci products as well as products from other designers like Hermes, YSL and Coach.

Please clone this repository and checkout the `feature/retailer-search` branch. You can get the app running locally to explore user experience, and you can run the test suites.

The task is to identify issues in the code that you would like to improve and bring these ideas to the pair programming interview.

Please do not write any code at this stage.

Expect the discussion in the interview to be around your findings so it would be helpful to write some notes to refer to. You can do this however you would prefer but some suggestions are:
- Add comments in the code.
- Make a new repo on your own GitHub account and raise a PR for the `feature/retailer-search` branch pointing at the `main` branch. Add comments directly in the GitHub PR.
- Make notes in the `candidate-notes.md` file.

We are interested in:
- achieving the acceptance criteria
- user experience
- API design
- frontend/backend robustness
- scalability considerations
- production readiness
- type safety and maintainability

Please do not spend more than 1 hour on this.

## Requirements

- Python 3.13+
- [uv](https://docs.astral.sh/uv/getting-started/installation/) (Python package manager)
- Node.js 24+ via [nvm](https://github.com/nvm-sh/nvm)

## Setup

```bash
make setup
```

Then start the frontend and backend servers in separate terminals:

```bash
make start-backend
```

```bash
make start-frontend
```

Once the servers are running, the API will be available at `http://localhost:8000` and the app at `http://localhost:5173`.

> `make setup` and `make start-backend` work on Mac, Linux, and Windows.

## Tests

You can run the backend and frontend tests with the following commands:

```bash
make test-backend
```

```bash
make test-frontend
```