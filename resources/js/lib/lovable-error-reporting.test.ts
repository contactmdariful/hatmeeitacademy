// @vitest-environment node
import {afterEach,it,expect,vi} from 'vitest';
import {reportLovableError} from './lovable-error-reporting';
afterEach(()=>vi.unstubAllGlobals());
it('actual telemetry hooks receive no raw error or private context',()=>{
 const captureException=vi.fn(),report=vi.fn();vi.stubGlobal('window',{__lovableEvents:{captureException},__lovableReportRuntimeError:report,location:{pathname:'/private/MOCK_PRIVATE_TOKEN'}});
 reportLovableError(new Error('MOCK_PRIVATE_TOKEN',{cause:{token:'MOCK_PRIVATE_TOKEN'}}),{token:'MOCK_PRIVATE_TOKEN'});
 expect(captureException).toHaveBeenCalledOnce();expect(report).toHaveBeenCalledOnce();
 expect(captureException.mock.calls[0]?.[0]?.message).toBe('Application failure (Error)');
 expect(JSON.stringify(captureException.mock.calls)).not.toContain('MOCK_PRIVATE_TOKEN');expect(JSON.stringify(report.mock.calls)).not.toContain('MOCK_PRIVATE_TOKEN');
 expect(report.mock.calls[0]?.[0]).toEqual({message:'Application failure (Error)'});expect(captureException.mock.calls[0]?.[1]).toEqual({event:'application_error',boundary:'tanstack_root_error_component',type:'Error'});
});
it('SSR does not call browser telemetry',()=>{vi.stubGlobal('window',undefined);expect(()=>reportLovableError(new Error('mock'))).not.toThrow();});