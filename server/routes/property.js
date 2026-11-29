const express = require('express');
const router = express.Router();
const Property = require('../models/Property');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { logAudit } = require('../utils/audit');
const rl = (req)=> (req.user.role||'').toLowerCase();
const { propertyManagerFilter } = require('../utils/propertyAccess');
const { buildPropertyListFilter } = require('../utils/propertyListing');


const resolveUser = async (emailOrId)=>{
  if(!emailOrId || !String(emailOrId).trim()) return null;
  const v = String(emailOrId).trim();
  return await User.findOne({ $or: [{ email: v }, { uniqueId: v }] });
};

router.post('/', auth, async (req,res)=>{
  try{
    const r = rl(req);
    if(!['admin','agent','owner'].includes(r)) return res.status(403).json({msg:'Not allowed'});
    let ownerId = null, agentId = null;
    if(r==='owner'){
      ownerId = req.user.id;
    } else if(r==='agent'){
      agentId = req.user.id;
      const ou = await resolveUser(req.body.ownerEmailOrId);
      if(ou) ownerId = ou._id;
    } else {
      const ou = await resolveUser(req.body.ownerEmailOrId);
      if(ou) ownerId = ou._id;
      const au = await resolveUser(req.body.agentEmailOrId);
      if(au) agentId = au._id;
    }
    const { ownerEmailOrId, agentEmailOrId, ...data } = req.body;
    const p = await Property.create({ ...data, price: Number(data.price), owner: req.user.id, ownerId, agentId, status: r==='admin' ? 'approved' : 'pending' });
    logAudit(req,'Property Created','"'+p.title+'" added');
    res.json(p);
  }catch(e){ res.status(500).json({msg:e.message}); }
});

router.put('/:id/approve', auth, async (req,res)=>{
  try{
    if(rl(req)!=='admin') return res.status(403).json({msg:'Not allowed'});
    const p = await Property.findById(req.params.id);
    if(!p) return res.status(404).json({msg:'Not found'});
    p.status = 'approved'; await p.save();
    const notify = require('../utils/notify');
    logAudit(req,'Property Approved','"'+p.title+'" approved');
    await notify(p.ownerId||p.owner, 'Property Approved', 'Your property "'+p.title+'" is approved and now live.', 'success');
    res.json(p);
  }catch(e){ res.status(500).json({msg:e.message}); }
});
router.put('/:id/reject', auth, async (req,res)=>{
  try{
    if(rl(req)!=='admin') return res.status(403).json({msg:'Not allowed'});
    const p = await Property.findById(req.params.id);
    if(!p) return res.status(404).json({msg:'Not found'});
    p.status = 'rejected'; await p.save();
    const notify = require('../utils/notify');
    logAudit(req,'Property Rejected','"'+p.title+'" rejected');
    await notify(p.ownerId||p.owner, 'Property Rejected', 'Your property "'+p.title+'" was rejected. Please contact admin.', 'warning');
    res.json(p);
  }catch(e){ res.status(500).json({msg:e.message}); }
});
// Public discovery exposes approved listings only; pending/rejected inventory stays private.
router.get('/', async (req,res)=>{
  try{
    const q = buildPropertyListFilter(req.query, 'approved');
    const list = await Property.find(q).sort({createdAt:-1}).lean();
    return res.json(list);
  }catch(e){
    if (e instanceof TypeError) return res.status(400).json({msg:e.message});
    return res.status(500).json({msg:'Unable to load properties.'});
  }
});

// Authenticated property managers can review all listings within their assigned scope.
router.get('/manage', auth, async (req,res)=>{
  try{
    const scope = propertyManagerFilter(req.user);
    if (scope === null) return res.status(403).json({msg:'Not allowed'});
    const q = { ...scope, ...buildPropertyListFilter(req.query, null) };
    const list = await Property.find(q).sort({createdAt:-1}).lean();
    return res.json(list);
  }catch(e){
    if (e instanceof TypeError) return res.status(400).json({msg:e.message});
    return res.status(500).json({msg:'Unable to load managed properties.'});
  }
});

router.delete('/:id', auth, async (req,res)=>{
  const r = rl(req);
  const p = await Property.findById(req.params.id);
  if(!p) return res.status(404).json({msg:'Not found'});
  const ok = r==='admin'
    || (r==='agent' && String(p.agentId)===String(req.user.id))
    || (r==='owner' && String(p.ownerId)===String(req.user.id));
  if(!ok) return res.status(403).json({msg:'Not allowed'});
  await p.deleteOne();
  res.json({msg:'Deleted'});
});

router.put('/:id', auth, async (req,res)=>{
  try{
    const r = rl(req);
    const p = await Property.findById(req.params.id);
    if(!p) return res.status(404).json({msg:'Not found'});
    const ok = r==='admin'
      || (r==='agent' && String(p.agentId)===String(req.user.id))
      || (r==='owner' && String(p.ownerId)===String(req.user.id));
    if(!ok) return res.status(403).json({msg:'Not allowed'});
    let ownerId = p.ownerId, agentId = p.agentId;
    if(r==='admin'){
      if(req.body.ownerEmailOrId){
        const ou = await resolveUser(req.body.ownerEmailOrId);
        if(ou) ownerId = ou._id;
      }
      if(req.body.agentEmailOrId){
        const au = await resolveUser(req.body.agentEmailOrId);
        if(au) agentId = au._id;
      }
    }
    const { ownerEmailOrId, agentEmailOrId, ...data } = req.body;
    if(data.price) data.price = Number(data.price);
    Object.assign(p, data, { ownerId, agentId });
    await p.save();
    res.json(p);
  }catch(e){ res.status(500).json({msg:e.message}); }
});
module.exports = router;

