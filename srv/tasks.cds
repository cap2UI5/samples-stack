using { stack } from '../db/schema';

@requires: 'authenticated-user'
service TaskService {
  @restrict: [
    { grant: 'READ', to: 'authenticated-user' },
    { grant: ['CREATE','UPDATE','DELETE'], to: 'admin' }
  ]
  entity Tasks as projection on stack.Tasks;
  @requires: 'admin' action submit(id: UUID not null) returns String;
  @requires: 'admin' action suggest(title: String(120) not null) returns String;
}
