namespace stack;
using { cuid, managed } from '@sap/cds/common';

entity Orders : cuid, managed {
  supplier : String(10) not null;
  item : String(100) not null;
  amount : Decimal(13,2) not null;
  status : String(12) default 'Open';
  workflow : String(120);
}

entity Decisions : cuid, managed {
  orderID : UUID;
  outcome : String(20);
  workflow : String(120);
}
