.PHONY: setup setup-backend setup-frontend start-backend start-frontend test-backend test-frontend

NVM_DIR ?= $(HOME)/.nvm

setup: setup-backend setup-frontend

setup-backend:
	cd backend && uv sync
	cd backend && uv run python manage.py migrate
	cd backend && uv run python manage.py loaddata retailers/fixtures/retailers.json

setup-frontend:
	bash -c 'source $(NVM_DIR)/nvm.sh && cd frontend && nvm use && npm install'

start-backend:
	cd backend && uv run python manage.py runserver

start-frontend:
	bash -c 'source $(NVM_DIR)/nvm.sh && cd frontend && nvm use && npm run dev'

test-backend:
	cd backend && uv run pytest

test-frontend:
	bash -c 'source $(NVM_DIR)/nvm.sh && cd frontend && nvm use && npm test'
