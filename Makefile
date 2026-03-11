BASE := http://localhost:3000
PROD := https://friday-emails.vercel.app
SECRET := 7a4df426e802ec19ce498861ca40eed096dd86f5944700120274cf2d10641fa0

.PHONY: test health send send-sms bad-auth bad-body receive inbox logs logs-search migrate prod-test prod-send prod-inbox prod-logs

migrate:
	npx prisma migrate dev --name init

test: health send bad-auth bad-body receive logs
	@echo "\nAll tests ran."

health:
	@echo "\n=== Health check ==="
	@curl -s $(BASE)/api/health | jq .

send:
	@echo "\n=== Send email ==="
	@curl -s -X POST $(BASE)/api/send \
		-H "Content-Type: application/json" \
		-d '{"to":"glenvar2022@gmail.com","subject":"Test from FridayEmails","body":"Hello from the relay service!","type":"email","secret":"$(SECRET)"}' | jq .

send-sms:
	@echo "\n=== Send SMS ==="
	@curl -s -X POST $(BASE)/api/send \
		-H "Content-Type: application/json" \
		-d '{"to":"5405253522@vtext.com","subject":"SMS Test","body":"Hello via SMS gateway","type":"sms","secret":"$(SECRET)"}' | jq .

bad-auth:
	@echo "\n=== Bad auth (expect 401) ==="
	@curl -s -X POST $(BASE)/api/send \
		-H "Content-Type: application/json" \
		-d '{"to":"x","subject":"x","body":"x","type":"email","secret":"wrong"}' | jq .

bad-body:
	@echo "\n=== Missing fields (expect 400) ==="
	@curl -s -X POST $(BASE)/api/send \
		-H "Content-Type: application/json" \
		-d '{"to":"test@example.com","secret":"$(SECRET)"}' | jq .

receive:
	@echo "\n=== Receive webhook ==="
	@curl -s -X POST $(BASE)/api/receive \
		-H "Content-Type: application/json" \
		-d '{"from":"someone@example.com","to":"jarvis.friday.coms@gmail.com","subject":"Inbound test","body":"Simulated inbound message.","channel":"email","secret":"$(SECRET)"}' | jq .

inbox:
	@echo "\n=== Check inbox (IMAP) ==="
	@curl -s -H "Authorization: Bearer $(SECRET)" "$(BASE)/api/inbox" | jq .

logs:
	@echo "\n=== Fetch logs ==="
	@curl -s -H "Authorization: Bearer $(SECRET)" "$(BASE)/api/logs?limit=5" | jq .

logs-search:
	@echo "\n=== Logs with search ==="
	@curl -s -H "Authorization: Bearer $(SECRET)" "$(BASE)/api/logs?limit=5&search=test&direction=outbound" | jq .

prod-test: prod-send prod-inbox prod-logs
	@echo "\nProd tests ran."

prod-send:
	@echo "\n=== Prod: Send email ==="
	@curl -s -X POST $(PROD)/api/send \
		-H "Content-Type: application/json" \
		-d '{"to":"glenvar2022@gmail.com","subject":"Prod Test","body":"Hello from Vercel!","type":"email","secret":"$(SECRET)"}' | jq .

prod-inbox:
	@echo "\n=== Prod: Check inbox (IMAP) ==="
	@curl -s -H "Authorization: Bearer $(SECRET)" "$(PROD)/api/inbox" | jq .

prod-logs:
	@echo "\n=== Prod: Fetch logs ==="
	@curl -s -H "Authorization: Bearer $(SECRET)" "$(PROD)/api/logs?limit=5" | jq .
