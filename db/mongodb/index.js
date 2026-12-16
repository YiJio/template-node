// packages
import mongoose from 'mongoose';
// models
import * as models from './models/index.js';

export async function connect() {
	if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set.');
	const conn = await mongoose.connect(process.env.MONGO_URI);
	console.log(`MongoDB connected: ${conn.connection.host}`);
}

export async function disconnect() {
	await mongoose.disconnect();
}

const toRecord = (doc) => {
	if (!doc) return null;
	const { _id, __v, ...rest } = doc;
	return { id: String(_id), ...rest };
};

const toFilter = ({ id, ...rest }) => (id ? { _id: id, ...rest } : rest);
const isId = (id) => mongoose.isValidObjectId(id);

export function createRepository(name) {
	const Model = models[name];

	return {
		async create(data) { return toRecord((await Model.create(data)).toObject()); },
		async findById(id) { return isId(id) ? toRecord(await Model.findById(id).lean()) : null; },
		async findOne(filter) { return toRecord(await Model.findOne(toFilter(filter)).lean()); },
		async find(filter = {}) { return (await Model.find(toFilter(filter)).lean()).map(toRecord); },
		async updateById(id, patch, where = {}) {
			if (!isId(id)) return null;
			return toRecord(await Model.findOneAndUpdate({ ...where, _id: id }, patch, { returnDocument: 'after' }).lean());
		},
		async deleteById(id) { return isId(id) && (await Model.deleteOne({ _id: id })).deletedCount === 1; },
		async deleteMany(filter) { return (await Model.deleteMany(toFilter(filter))).deletedCount; },
	};
}
