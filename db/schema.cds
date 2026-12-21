namespace stack;
using { cuid, managed } from '@sap/cds/common';

entity Tasks : cuid, managed {
  title : String(120) not null;
  done  : Boolean default false;
}
