using {stack} from '../db/purchase';
@requires: 'authenticated-user'
service PurchasingService {
  @readonly entity Orders as projection on stack.Orders;
  @requires:'admin' @readonly entity Decisions as projection on stack.Decisions;
  @requires:'admin' action saveOrder(id: UUID, item: String(100) not null, supplier: String(10) not null, amount: Decimal(13,2) not null) returns UUID;
  @requires:'admin' action deleteOrder(id: UUID not null) returns Boolean;
  @requires:'admin' action requestApproval(id: UUID not null) returns String;
  @requires:'admin' action decide(id: UUID not null, approve: Boolean not null) returns String;
}
