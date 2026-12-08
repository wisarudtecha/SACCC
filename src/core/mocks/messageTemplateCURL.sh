# messageTemplateCURL.sh

## query

### GetMessageTemplateLists

#### REST API Endpoint: GET /api/v1/message_templates

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: MessageTemplateListInput) { MessageTemplate { GetMessageTemplateLists(input: $input) { status msg currentPage pageSize totalFiltered totalRecords totalPage data desc } } }",
    "variables": {
      "input": {
        "type": "email",
        "start": 0,
        "length": 20
      }
    }
  }'

---

### GetMessageTemplateById

#### REST API Endpoint: GET /api/v1/message_templates/{msgId}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: GetIdInput) { MessageTemplate { GetMessageTemplateById(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "22b19af6-1c90-432a-b293-ad4f7aa75ce0"
      }
    }
  }'

---

## mutation

### CreateMessageTemplate

#### REST API Endpoint: POST /api/v1/message_templates/add

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation CreateMessageTemplate($input: MessageTemplateInput!) { MessageTemplate { CreateMessageTemplate(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "name": "case-created",
        "type": "email",
        "body": "<p>New case {{caseId}} created</p>",
        "active": true
      }
    }
  }'

---

### UpdateMessageTemplate

#### REST API Endpoint: PATCH /api/v1/message_templates/{msgId}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation UpdateMessageTemplate($input: MessageTemplateUpdateInput!) { MessageTemplate { UpdateMessageTemplate(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "22b19af6-1c90-432a-b293-ad4f7aa75ce0",
        "body": "<p>Updated: case {{caseId}}-</p>"
      }
    }
  }'

---

### DeleteMessageTemplate

#### REST API Endpoint: DELETE /api/v1/message_templates/{msgId}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation DeleteMessageTemplate($input: GetIdInput!) { MessageTemplate { DeleteMessageTemplate(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "22b19af6-1c90-432a-b293-ad4f7aa75ce0"
      }
    }
  }'
