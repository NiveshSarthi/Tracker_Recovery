import express from 'express';
import * as models from '../models/index.js';

const router = express.Router();

// Helper to get model by name (case insensitive)
const getModel = (entityName) => {
    const name = Object.keys(models).find(key => key.toLowerCase() === entityName.toLowerCase());
    return name ? models[name] : null;
};

// Filter (Search) - Emulates base44.entities.Entity.filter(query)
router.post('/:entity/filter', async (req, res) => {
    try {
        const Model = getModel(req.params.entity);
        if (!Model) return res.status(404).json({ error: 'Entity not found' });

        const filters = { ...req.body };
        const sort = filters._sort || { created_at: -1 };
        const limit = filters._limit || 1000;

        // Support querying by both _id and custom id field
        if (filters.id) {
            const idVal = filters.id;
            delete filters.id;
            filters.$or = [
                { _id: idVal.match(/^[0-9a-fA-F]{24}$/) ? idVal : null }, // Only query _id if valid ObjectId format
                { id: idVal }
            ].filter(c => c._id !== null || c.id !== undefined);

            // If valid ObjectId wasn't found, just query id
            if (filters.$or.length === 0) {
                delete filters.$or;
                filters.id = idVal; // Revert if logic fails (fallback)
            } else if (filters.$or.length === 1 && filters.$or[0].id) {
                // Optimization: if only custom id (not valid ObjectId), just query that
                delete filters.$or;
                filters.id = idVal;
            }
        }

        // Convert sort string "-name" to object { name: -1 }
        let sortObj = sort;
        if (typeof sort === 'string') {
            const desc = sort.startsWith('-');
            const field = desc ? sort.substring(1) : sort;
            sortObj = { [field]: desc ? -1 : 1 };
        }

        const results = await Model.find(filters).sort(sortObj).limit(limit);
        res.json(results);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Create
router.post('/:entity', async (req, res) => {
    try {
        const Model = getModel(req.params.entity);
        if (!Model) {
            console.error(`Entity not found: ${req.params.entity}`);
            return res.status(404).json({ error: 'Entity not found' });
        }

        console.log(`Creating ${req.params.entity}:`, req.body);
        const item = new Model(req.body);
        await item.save();
        res.json(item);
    } catch (error) {
        console.error(`Error creating ${req.params.entity}:`, error);
        res.status(500).json({ error: error.message });
    }
});

// Update
router.patch('/:entity/:id', async (req, res) => {
    try {
        const Model = getModel(req.params.entity);
        if (!Model) return res.status(404).json({ error: 'Entity not found' });

        const updated = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json(updated);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get by ID
router.get('/:entity/:id', async (req, res) => {
    try {
        const Model = getModel(req.params.entity);
        if (!Model) return res.status(404).json({ error: 'Entity not found' });

        const item = await Model.findById(req.params.id);
        if (!item) return res.status(404).json({ error: 'Item not found' });
        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete
router.delete('/:entity/:id', async (req, res) => {
    try {
        const Model = getModel(req.params.entity);
        if (!Model) return res.status(404).json({ error: 'Entity not found' });

        await Model.findByIdAndDelete(req.params.id);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
