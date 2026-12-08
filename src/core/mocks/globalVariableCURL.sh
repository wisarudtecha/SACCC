# globalVariableCURL.sh

## query

### GetPlaceholders

#### REST API Endpoint: GET /api/v1/global_variable/placeholders

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query { GlobalVariable { GetPlaceholders { status msg data desc } } }"
  }'

---

### GetListGlobalVariable

#### REST API Endpoint: GET /api/v1/global_variables

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: GlobalVariableListInput) { GlobalVariable { GetListGlobalVariable(input: $input) { status msg currentPage pageSize totalFiltered totalRecords totalPage data desc } } }",
    "variables": {
      "input": {
        "type": "system",
        "start": 0,
        "length": 10
      }
    }
  }'

---

### GetGlobalVariableById

#### REST API Endpoint: GET /api/v1/global_variables/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: GetIdInput) { GlobalVariable { GetGlobalVariableById(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "38174e9c-bf75-442b-a27e-fd2e1159372e"
      }
    }
  }'

---

## mutation

### CreateGlobalVariable

#### REST API Endpoint: POST /api/v1/global_variables/add

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation CreateGlobalVariable($input: GlobalVariableInput!) { GlobalVariable { CreateGlobalVariable(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "category": "custom",
        "key": "memberNo",
        "label": "Member Number",
        "labelTh": "หมายเลขสมาชิก",
        "source": "form_answers",
        "field": "memberNo",
        "active": true
      }
    }
  }'

---

### UpdateGlobalVariable

#### REST API Endpoint: PATCH /api/v1/global_variables/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation UpdateGlobalVariable($input: GlobalVariableUpdateInput!) { GlobalVariable { UpdateGlobalVariable(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "38174e9c-bf75-442b-a27e-fd2e1159372e",
        "label": "Member Number Updated"
      }
    }
  }'

---

### DeleteGlobalVariable

#### REST API Endpoint: DELETE /api/v1/global_variables/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation DeleteGlobalVariable($input: GetIdInput!) { GlobalVariable { DeleteGlobalVariable(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "38174e9c-bf75-442b-a27e-fd2e1159372e"
      }
    }
  }'
