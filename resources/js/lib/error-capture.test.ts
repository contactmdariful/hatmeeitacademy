// @vitest-environment node
import {it,expect,vi} from 'vitest';
it('actual console adapter drops raw arguments and retains safe references',async()=>{
 const original=console.error;const sink=vi.fn();console.error=sink;
 try {
  await import('./error-capture');
  console.error('MOCK_PRIVATE_TOKEN',new Error('MOCK_PRIVATE_TOKEN'),{token:'MOCK_PRIVATE_TOKEN'});
  expect(sink).toHaveBeenCalledOnce();expect(JSON.stringify(sink.mock.calls)).not.toContain('MOCK_PRIVATE_TOKEN');
  console.error({event:'application_error',boundary:'server_fetch',type:'TypeError',reference:'12345678-1234-1234-1234-123456789abc'});
  expect(sink.mock.calls[1]?.[0]?.items).toContainEqual({event:'application_error',boundary:'server_fetch',type:'TypeError',reference:'12345678-1234-1234-1234-123456789abc'});
 } finally {console.error=original;}
});