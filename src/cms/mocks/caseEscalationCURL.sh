# caseEscalationCURL.sh

## query

### GetListCaseEscalationRule

#### REST API Endpoint: GET /api/v1/case_escalation_rules

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: CaseEscalationRuleListInput) { CaseEscalationRule { GetListCaseEscalationRule(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "start": 0,
        "length": 10
      }
    }
  }'
  --response '{
    "currentPage": 1,
    "data": [
      {
        "id": 19,
        "groupId": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "level": 0,
        "type": "assign",
        "subject": "{{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
        "to": [
          "nathamon.sawangpop@lotuss.com"
        ],
        "cc": [
          "sutthasinee.pongnumkul@lotuss.com"
        ],
        "bcc": [],
        "sla": 30,
        "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
        "active": true,
        "createdAt": "2026-12-09T03:31:13.052504Z",
        "updatedAt": "2026-12-09T04:02:51.076956Z",
        "createdBy": "apiwat.rod",
        "updatedBy": "apiwat.rod"
      }
    ],
    "msg": "Success",
    "pageSize": 10,
    "status": "0",
    "totalFiltered": 1,
    "totalPage": 1,
    "totalRecords": 1
  }'

---

### GetCaseEscalationRuleById

#### REST API Endpoint: GET /api/v1/case_escalation_rules/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query ($input: GetIdInput) { CaseEscalationRule { GetCaseEscalationRuleById(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8"
      }
    }
  }'
  --response '{
    "status": "0",
    "msg": "Success",
    "data": [
      {
        "id": 19,
        "groupId": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "level": 0,
        "type": "assign",
        "subject": "{{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
        "to": [
          "nathamon.sawangpop@lotuss.com"
        ],
        "cc": [
          "sutthasinee.pongnumkul@lotuss.com"
        ],
        "bcc": [],
        "sla": 30,
        "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
        "active": true,
        "createdAt": "2026-12-09T03:31:13.052504Z",
        "updatedAt": "2026-12-09T04:02:51.076956Z",
        "createdBy": "apiwat.rod",
        "updatedBy": "apiwat.rod"
      },
      {
        "id": 20,
        "groupId": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "level": 1,
        "type": "escalate",
        "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
        "to": [
          "nathamon.sawangpop@lotuss.com"
        ],
        "cc": [
          "sutthasinee.pongnumkul@lotuss.com"
        ],
        "bcc": [],
        "sla": 40,
        "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
        "active": true,
        "createdAt": "2026-12-09T03:31:13.052504Z",
        "updatedAt": "2026-12-09T04:02:51.076956Z",
        "createdBy": "apiwat.rod",
        "updatedBy": "apiwat.rod"
      },
      {
        "id": 21,
        "groupId": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "level": 2,
        "type": "escalate",
        "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
        "to": [
          "nathamon.sawangpop@lotuss.com"
        ],
        "cc": [
          "sutthasinee.pongnumkul@lotuss.com"
        ],
        "bcc": [],
        "sla": 50,
        "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
        "active": true,
        "createdAt": "2026-12-09T03:31:13.052504Z",
        "updatedAt": "2026-12-09T04:02:51.076956Z",
        "createdBy": "apiwat.rod",
        "updatedBy": "apiwat.rod"
      },
      {
        "id": 22,
        "groupId": "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "level": 3,
        "type": "escalate",
        "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
        "to": [
          "nathamon.sawangpop@lotuss.com"
        ],
        "cc": [
          "sutthasinee.pongnumkul@lotuss.com"
        ],
        "bcc": [],
        "sla": 60,
        "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
        "active": true,
        "createdAt": "2026-12-09T03:31:13.052504Z",
        "updatedAt": "2026-12-09T04:02:51.076956Z",
        "createdBy": "apiwat.rod",
        "updatedBy": "apiwat.rod"
      }
    ],
    "desc": ""
  }'

---

### GetCaseEscalationPreview

#### REST API Endpoint: GET /api/v1/case/caseId/{caseId}/escalation-preview

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query GetPreview($input: CaseEscalationPreviewInput!) { CaseEscalation { GetCaseEscalationPreview(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "caseId": "D261215-00008"
      }
    }
  }'
  --response '{
    "data": [
      {
        "channel": "email",
        "orgId": "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
        "caseId": "D261215-00008",
        "email": {
          "to": [
            "nathamon.sawangpop@lotuss_.com",
            "apiwat.jane@gmail.com"
          ],
          "cc": [
            "sutthasinee.pongnumkul@lotuss_.com"
          ],
          "bcc": [],
          "subject": "Accident + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า] + D261215-00008 + Watee Thaiprasonk + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา",
          "body": "Case Number : D261215-00008\nCase Type : Accident + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า]\nCase Origin : 01\nสาขา (Store) : มินิ ซูเปอร์มาร์เก็ต_รามอินทรา\nชื่อลูกค้า (Customer Name) : Watee Thaiprasonk\nหมายเลขบัตรประจำตัวประชาชน (ID card number) : 1234567890121\nหมายเลขโทรศัพท์ (Phone number) : 0899181637\nหมายเลขสมาชิก My Lotus's (Member number My Lotus's) :\nวันที่รับเรื่อง (Date/Time Opened) : 2026-12-15 06:41\nวันที่ครบกำหนด (End Time for SLA Formula) : 2026-12-15 14:41\nผู้รับเรื่อง (Name) : Apiwat Rodchuajeen\nรายละเอียด (Description) : ทดสอบ email escalation full loop (consumer+SMTP send)"
        }
      }
    ],
    "msg": "OK",
    "status": "0"
  }'

---

## mutation

### SaveCaseEscalationRule

#### REST API Endpoint: POST /api/v1/case_escalation_rules/save

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation SaveCaseEscalationRule($input: SaveCaseEscalationRuleInput!) { CaseEscalationRule { SaveCaseEscalationRule(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "typeId": "961a66be-1f90-4ce8-92c9-3de8ca65a21d",
        "sTypeId": "fa8b029d-f225-4942-ad48-7af56b771269",
        "levels": [
          {
            "level": 0,
            "subject": "{{case.typeName}} + {{case.subTypeName}} + {{case.id}}",
            "to": [
              "nathamon.sawangpop@lotuss.com"
            ],
            "cc": [
              "sutthasinee.pongnumkul@lotuss.com"
            ],
            "bcc": [],
            "sla": 30,
            "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
            "active": true,
            "type": "assign"
          },
          {
            "level": 1,
            "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}}",
            "to": [
              "nathamon.sawangpop@lotuss.com"
            ],
            "cc": [
              "sutthasinee.pongnumkul@lotuss.com"
            ],
            "bcc": [],
            "sla": 40,
            "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
            "active": true,
            "type": "escalate"
          },
          {
            "level": 2,
            "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}}",
            "to": [
              "nathamon.sawangpop@lotuss.com"
            ],
            "cc": [
              "sutthasinee.pongnumkul@lotuss.com"
            ],
            "bcc": [],
            "sla": 50,
            "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
            "active": true,
            "type": "escalate"
          },
          {
            "level": 3,
            "subject": "Follow up + {{case.typeName}} + {{case.subTypeName}} + {{case.id}}",
            "to": [
              "nathamon.sawangpop@lotuss.com"
            ],
            "cc": [
              "sutthasinee.pongnumkul@lotuss.com"
            ],
            "bcc": [],
            "sla": 60,
            "msgId": "02213556-7988-412b-99ef-5c664cab48d9",
            "active": true,
            "type": "escalate"
          }
        ]
      }
    }
  }'

---

### DeleteCaseEscalationRule

#### REST API Endpoint: DELETE /api/v1/case_escalation_rules/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation DeleteCaseEscalationRule($input: GetIdInput!) { CaseEscalationRule { DeleteCaseEscalationRule(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "63dd41e4-22aa-446d-8049-439d0245233b"
      }
    }
  }'

---

### SendCaseEscalationManual

#### REST API Endpoint: POST /api/v1/case/escalation-manual

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "mutation SendManual($input: CaseEscalationManualInput!) { CaseEscalation { SendCaseEscalationManual(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "channel": "email",
        "caseId": "D261215-00008",
        "email": {
          "to": [
            "nathamon.sawangpop@lotuss_.com",
            "apiwat.jane@gmail.com"
          ],
          "cc": [
            "sutthasinee.pongnumkul@lotuss_.com"
          ],
          "bcc": [],
          "subject": "Accident + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา + D261215-00008",
          "body": "Case Number : D261215-00008\nCase Type : Accident\n..."
        }
      }
    }
  }'
  --response '{
    "CaseEscalation": {
      "SendCaseEscalationManual": {
        "status": "0",
        "msg": "OK",
        "data": null,
        "desc": "published"
      }
    }
  }'
