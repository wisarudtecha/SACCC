# storeCURL.sh

## query

### GetListStore

#### REST API Endpoint: GET /api/v1/store

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
  "query": "query ($input: ListDataInput!) { Store { GetListStore(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "start": 0,
      "length" : 20
    }
  }
}'

---

## mutation

### CreateStore

#### REST API Endpoint: POST /api/v1/store

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
  "query": "mutation ($input: StoreInput!) { Store { CreateStore(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "en": "HYPERMARKET_SEACON",
      "th": "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
      "discount": 0,
      "active": true,
      "distId": "5001",
      "format": "Hypermarket",
      "locationCode": "TH15000001",
      "countryId": "Hyper SOUTH",
      "email": "store001@lotuss.com",
      "agmZone": "Hyper Area General Manager 11_Eastern (Upper)",
      "rd": "Panreuthai Julmaneechoti",
      "agmNo": "Hyper AGM-11",
      "agmName": "Hyper AGM-11 Sombat Tangkapanich",
      "agmMail": "Sombat.Tangkapanich@lotuss.com",
      "gpm": "GPM 37 Rarinporn Chanthree",
      "gpmMail": "Rarinporn.Chanthree@lotuss.com",
      "storeMgrName": "Chatchada Sukcharoen",
      "storeMgrTel": "095-459-2068",
      "sfcAssignment": "Not in scope",
      "sfc": "Not in scope",
      "sfcMail": "Not in scope",
      "sfcTel": "Not in scope",
      "goDate": "Friday, October 28, 1994",
      "openTime": "09.00-21.00 (12Hrs)",
      "provId": "BANGKOK",
      "address": "เลขที่ 55/2 ถ.ศรีนครินทร์ แขวงหนองบอน เขตประเวศ กทม. 10250",
      "storeTel": "027219088",
      "tel2": "0",
      "latLong": "13.6924626,100.6485545",
      "zone": "Hyper_BKK/Vicinities",
      "remark": ""
    }
  }
}'

---

### UpdateStore

#### REST API Endpoint: PUT /api/v1/store/{storeId}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
  "query": "mutation ($input: StoreInput!) { Store { UpdateStore(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "id": "ff281bce-880b-4a93-bed8-20d95a83c682",
      "active": false, 
      "discount": 21,
      "en": "Store2",
      "th": "คลังสินค้า 2"
    }
  }
}'

---

### DeleteStore

#### REST API Endpoint: DELETE /api/v1/store/{storeId}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
  "query": "mutation ($input: GetIdInput!) { Store { DeleteStore(input: $input) { status msg data desc } } }",
  "variables": {
    "input": {
      "id": "ef454f15-35a2-4783-b099-76ce789c8e1c"
    }
  }
}'

### ImportStore

#### REST API Endpoint: POST /api/v1/store/bulk_import

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --header 'apollo-require-preflight: true' \
  --form 'operations={
    \"query\": \"mutation ImportStore(\$input: ImportStoreInput\!) { Store { ImportStore(input: \$input) { status msg desc data } } }\",
    \"variables\": { \"input\": { \"file\": null } }
  }' \
  --form 'map={ \"0\": [\"variables.input.file\"] }' \
  --form '0=@Wk3onmII3/StoreListTemplate.csv'

### BulkUpdateStoreEmail

#### REST API Endpoint: POST /api/v1/store/bulk_update_email

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --header 'apollo-require-preflight: true' \
  --form 'operations={
    \"query\": \"mutation BulkUpdateStoreEmail(\$input: BulkUpdateStoreEmailInput\!) { Store { BulkUpdateStoreEmail(input: \$input) { status msg desc data } } }\",
    \"variables\": { \"input\": { \"file\": null } }
  }' \
  --form 'map={ \"0\": [\"variables.input.file\"] }' \
  --form '0=@KuiN4b96J/LoopMail.csv'
  --data '"data": {
    "Store": {
      "BulkUpdateStoreEmail": {
        "status": "0",
        "msg": "Success",
        "desc": "",
        "data": {
          "total": 2492,
          "updated": 2371,
          "notFound": 121,
          "failed": 0,
          "dryRun": false,
          "issues": [
            {
              "row": 2264,
              "distId": "110035",
              "status": "notFound",
              "error": "no existing store with this District ID"
            },
            {
              "row": 2271,
              "distId": "110159",
              "status": "notFound",
              "error": "no existing store with this District ID"
            }
          ]
        }
      }
    }
  }'
