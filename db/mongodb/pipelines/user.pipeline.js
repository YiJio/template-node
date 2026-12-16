// packages
import mongoose from 'mongoose';

// sample aggregation: a user with the number of items they own
// usage: await User.aggregate(getUserWithItemCountPipeline(userId));
export const getUserWithItemCountPipeline = (id) => [
	{ $match: { _id: new mongoose.Types.ObjectId(id) } },
	{ $lookup: { from: 'items', let: { uid: { $toString: '$_id' } }, pipeline: [{ $match: { $expr: { $eq: ['$ownerId', '$$uid'] } } }], as: 'items' } },
	{ $project: { displayName: 1, itemCount: { $size: '$items' } } },
];
