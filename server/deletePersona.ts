import {and,eq} from 'drizzle-orm';
import {personas,generatedImages,revenueEntries,plannedPosts,workspaceStates} from '../shared/schema';
import {identityOwnerKey} from './identityOwnerKey';

export async function deletePersonaRecords(db:any,owner:string,id:string) {
  return db.transaction(async (tx:any)=>{
    for(const table of [generatedImages,revenueEntries,plannedPosts]){
      await tx.delete(table).where(and(eq(table.personaClientId,id),eq(table.userId,owner)));
    }
    await tx.delete(workspaceStates).where(and(eq(workspaceStates.userId,identityOwnerKey(owner)),eq(workspaceStates.stateKey,id)));
    await tx.delete(personas).where(and(eq(personas.clientId,id),eq(personas.userId,owner)));
  });
}
