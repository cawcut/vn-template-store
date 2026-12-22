import { test, expect } from '../support/fixtures.js';
test('API token creation follows the same horizontal draft form contract',async({adminPage:page,adminApi})=>{
 await page.goto('/admin/settings/api');
 const before=await(await adminApi.get('/api/admin/api-tokens')).json();
 await page.getByRole('button',{name:'Create Token',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Create Token',exact:true});
 const input=dialog.getByRole('textbox',{name:'Token Name',exact:true});await expect(input).toBeFocused();
 await expect(dialog.locator('.admin-modal-footer')).toHaveCount(0);
 const label=dialog.locator('label');const labelBox=await label.boundingBox();const inputBox=await input.boundingBox();expect(labelBox!.x+labelBox!.width).toBeLessThanOrEqual(inputBox!.x);
 await input.fill('Discard token fixture');await expect(dialog.getByRole('button',{name:'Create token',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect((await(await adminApi.get('/api/admin/api-tokens')).json()).items).toEqual(before.items);
});
