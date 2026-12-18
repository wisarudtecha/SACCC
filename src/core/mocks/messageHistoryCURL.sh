# messageHistoryCURL.sh

## query

### GetCaseMessageOutboundList

#### REST API Endpoint: GET /api/v1/case/message-outbound

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query GetOutboundList($input: CaseMessageListInput) { CaseMessageHistory { GetCaseMessageOutboundList(input: $input) { status msg data currentPage pageSize totalFiltered totalPage } } }",
    "variables": {
      "input": {
        "caseId": "",
        "start": 0,
        "length": 10
      }
    }
  }'

---

### GetCaseMessageOutboundById

#### REST API Endpoint: GET /api/v1/case/message-outbound/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Content-Type: application/json' \
  --header 'Authorization: Bearer {{bearer_token_graphql}}' \
  --body '{
    "query": "query GetOutboundById($input: GetIdInput!) { CaseMessageHistory { GetCaseMessageOutboundById(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "[uuid]"
      }
    }
  }'

---

### GetCaseMessageInboundList

#### REST API Endpoint: GET /api/v1/case/message-inbound

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Authorization: Bearer ' \
  --header 'Content-Type: application/json' \
  --body '{
    "query": "query GetInboundList($input: CaseMessageListInput) { CaseMessageHistory { GetCaseMessageInboundList(input: $input) { status msg data currentPage pageSize totalFiltered totalPage } } }",
    "variables": {
      "input": {
        "caseId": "",
        "start": 0,
        "length": 10
      }
    }
  }'
  --response '{
    "currentPage": 1,
    "data": [
      {
        "id": "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
        "caseId": "D261217-00002",
        "channel": "email",
        "direction": "inbound",
        "source": "customer_reply",
        "status": 1,
        "parentMessageId": "e521367c-a94b-4baf-aebd-60acafcc9c64@gmail.com",
        "createdAt": "2026-12-17T05:04:05Z",
        "data": {
          "from": "apiwat.jane@gmail.com",
          "to": [
            "callvoice.aws.aeon.nonprd@gmail.com"
          ],
          "cc": [],
          "bcc": null,
          "subject": "Re: Accident + มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า] + D261217-00002 + {{ไม่มีข้อมูล}} + มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น",
          "body": "Reply  scenario test and full body message\r\n\r\nในวันที่ พฤหัส 17 ธ.ค. 2026 เวลา 11:47 น. SuperApp - Lotus <\r\ncallvoice.aws.aeon.nonprd@gmail.com> เขียนว่า:\r\n\r\n> Case Number : D261217-00002\r\n> Case Type : Accident + [Offline / Customer Service-อุบัติเหตุที่สาขา]\r\n> [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า]\r\n> Case Origin : 01\r\n> สาขา (Store) : มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น\r\n> ชื่อลูกค้า (Customer Name) : {{ไม่มีข้อมูล}}\r\n> หมายเลขบัตรประจำตัวประชาชน (ID card number) : {{ไม่มีข้อมูล}}\r\n> หมายเลขโทรศัพท์ (Phone number) : {{ไม่มีข้อมูล}}\r\n> หมายเลขสมาชิก My Lotus's (Member number My Lotus's) :\r\n> วันที่รับเรื่อง (Date/Time Opened) : 2026-12-17 04:47\r\n> วันที่ครบกำหนด (End Time for SLA Formula) : 2026-12-17 12:47\r\n> ผู้รับเรื่อง (Name) : Apiwat Rodchuajeen\r\n> รายละเอียด (Description) : xx\r\n>\r\n"
        }
      },
      {
        "id": "74562268-785e-461b-b01b-146c0fede7ab",
        "caseId": "D261217-00001",
        "channel": "email",
        "direction": "inbound",
        "source": "customer_reply",
        "status": 1,
        "parentMessageId": "6d7a914e-b0b8-4251-9c59-60cb3c8b26b7@gmail.com",
        "createdAt": "2026-12-17T03:04:47Z",
        "data": {
          "from": "apiwat.jane@gmail.com",
          "to": [
            "callvoice.aws.aeon.nonprd@gmail.com"
          ],
          "cc": [],
          "bcc": null,
          "subject": "Re: Accident + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า] + D261217-00001 + Watee Thaiprasonk + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา",
          "body": "hello test\r\n\r\nในวันที่ พฤหัส 17 ธ.ค. 2026 เวลา 09:59 น. SuperApp - Lotus <\r\ncallvoice.aws.aeon.nonprd@gmail.com> เขียนว่า:\r\n\r\n> Case Number : D261217-00001\r\n> Case Type : Accident + [Offline / Customer Service-อุบัติเหตุที่สาขา]\r\n> [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า]\r\n> Case Origin : 01\r\n> สาขา (Store) : มินิ ซูเปอร์มาร์เก็ต_รามอินทรา\r\n> ชื่อลูกค้า (Customer Name) : Watee Thaiprasonk\r\n> หมายเลขบัตรประจำตัวประชาชน (ID card number) : 1234567890121\r\n> หมายเลขโทรศัพท์ (Phone number) : 0899181637\r\n> หมายเลขสมาชิก My Lotus's (Member number My Lotus's) :\r\n> วันที่รับเรื่อง (Date/Time Opened) : 2026-12-17 02:57\r\n> วันที่ครบกำหนด (End Time for SLA Formula) : 2026-12-17 10:57\r\n> ผู้รับเรื่อง (Name) : Apiwat Rodchuajeen\r\n> รายละเอียด (Description) : ทดสอบ email escalation full loop (consumer+SMTP\r\n> send)\r\n>\r\n"
        }
      },
      {
        "id": "5a093f18-c8d9-4432-964c-e444e1818ba8",
        "caseId": "D261215-00014",
        "channel": "email",
        "direction": "inbound",
        "source": "customer_reply",
        "status": 1,
        "parentMessageId": "693c4dd7-df73-49d8-b345-b74c3df7550a@gmail.com",
        "createdAt": "2026-12-15T11:37:10Z",
        "data": {
          "from": "apiwat.jane@gmail.com",
          "to": null,
          "cc": null,
          "bcc": null,
          "subject": "Re: Accident + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า] + D261215-00014 + Watee Thaiprasonk + มินิ ซูเปอร์มาร์เก็ต_รามอินทรา",
          "body": ""
        }
      }
    ],
    "msg": "OK",
    "pageSize": 10,
    "status": "0",
    "totalFiltered": 3,
    "totalPage": 1
  }'

---

### GetCaseMessageInboundById

#### REST API Endpoint: GET /api/v1/case/message-inbound/{id}

postman request POST 'https://cc-bff-stg.one-sky.ai/graphql' \
  --header 'Authorization: Bearer ' \
  --header 'Content-Type: application/json' \
  --body '{
    "query": "query GetInboundById($input: GetIdInput!) { CaseMessageHistory { GetCaseMessageInboundById(input: $input) { status msg data desc } } }",
    "variables": {
      "input": {
        "id": "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c"
      }
    }
  }'
  --response '{
    "data": {
      "id": "5a94eaf9-b796-46c8-b66b-d1fbfa26a54c",
      "caseId": "D261217-00002",
      "channel": "email",
      "direction": "inbound",
      "source": "customer_reply",
      "status": 1,
      "parentMessageId": "e521367c-a94b-4baf-aebd-60acafcc9c64@gmail.com",
      "createdAt": "2026-12-17T05:04:05Z",
      "data": {
        "from": "apiwat.jane@gmail.com",
        "to": [
          "callvoice.aws.aeon.nonprd@gmail.com"
        ],
        "cc": [],
        "bcc": null,
        "subject": "Re: Accident + มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น + [Offline / Customer Service-อุบัติเหตุที่สาขา] [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า] + D261217-00002 + {{ไม่มีข้อมูล}} + มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น",
        "body": "Reply  scenario test and full body message\r\n\r\nในวันที่ พฤหัส 17 ธ.ค. 2026 เวลา 11:47 น. SuperApp - Lotus <\r\ncallvoice.aws.aeon.nonprd@gmail.com> เขียนว่า:\r\n\r\n> Case Number : D261217-00002\r\n> Case Type : Accident + [Offline / Customer Service-อุบัติเหตุที่สาขา]\r\n> [ภายในอาคาร] [พื้นที่ Mall โลตัสร้านเช่า]\r\n> Case Origin : 01\r\n> สาขา (Store) : มินิ ซูเปอร์มาร์เก็ต_มัญจาคีรี ขอนแก่น\r\n> ชื่อลูกค้า (Customer Name) : {{ไม่มีข้อมูล}}\r\n> หมายเลขบัตรประจำตัวประชาชน (ID card number) : {{ไม่มีข้อมูล}}\r\n> หมายเลขโทรศัพท์ (Phone number) : {{ไม่มีข้อมูล}}\r\n> หมายเลขสมาชิก My Lotus's (Member number My Lotus's) :\r\n> วันที่รับเรื่อง (Date/Time Opened) : 2026-12-17 04:47\r\n> วันที่ครบกำหนด (End Time for SLA Formula) : 2026-12-17 12:47\r\n> ผู้รับเรื่อง (Name) : Apiwat Rodchuajeen\r\n> รายละเอียด (Description) : xx\r\n>\r\n"
      }
    },
    "msg": "OK",
    "status": "0"
  }'

#### Remark: id = uuid
