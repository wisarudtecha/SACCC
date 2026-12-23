# caseUnitPauseResumeCURL.sh

## mutation

### PauseCaseSlaEvent - Case

#### REST API Endpoint: POST /api/v1/case/sla/pause-event

curl --location 'https://cc-bff-stg.one-sky.ai/graphql' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer {{bearer_token_graphql}}' \
--data '{
  "query": "mutation Pause($input: CaseSlaEventInput!) { CaseSlaEvent { PauseCaseSlaEvent(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "caseId": "D261222-00009"
    }
  }
}'

---

### PauseCaseSlaEvent - Unit

#### REST API Endpoint: POST /api/v1/case/sla/pause-event

curl --location 'https://cc-bff-stg.one-sky.ai/graphql' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer {{bearer_token_graphql}}' \
--data '{
  "query": "mutation Pause($input: CaseSlaEventInput!) { CaseSlaEvent { PauseCaseSlaEvent(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "caseId": "D261222-00007",
      "unitId": "UNIT-001"
    }
  }
}'

---

### ResumeCaseSlaEvent - Case

#### REST API Endpoint: POST /api/v1/case/sla/resume-event

curl --location 'https://cc-bff-stg.one-sky.ai/graphql' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer {{bearer_token_graphql}}' \
--data '{
  "query": "mutation Resume($input: CaseSlaEventInput!) { CaseSlaEvent { ResumeCaseSlaEvent(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "caseId": "D261222-00007"
    }
  }
}'

---

### ResumeCaseSlaEvent - Unit

#### REST API Endpoint: POST /api/v1/case/sla/resume-event

curl --location 'https://cc-bff-stg.one-sky.ai/graphql' \
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer {{bearer_token_graphql}}' \
--data '{
  "query": "mutation Resume($input: CaseSlaEventInput!) { CaseSlaEvent { ResumeCaseSlaEvent(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "caseId": "D261222-00007",
      "unitId": "UNIT-001"
    }
  }
}'
