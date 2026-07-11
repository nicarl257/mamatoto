const mongoose = require('mongoose');
const uri = "mongodb+srv://carlchrisk_db_user:4zMfjzx2zFMzyHLt@cluster0.pll5fnz.mongodb.net/?appName=Cluster0";
mongoose.connect(uri).then(async () => {
  const mothers = await mongoose.connection.db.collection('mothers').find({}).toArray();
  mothers.forEach(m => {
    console.log('---');
    console.log('Name:', m.name);
    console.log('Age:', m.age);
    console.log('Phone:', m.phoneNumber);
    console.log('NationalId:', m.nationalId);
    console.log('DOB:', m.dateOfBirth);
    console.log('County:', m.county);
    console.log('SubCounty:', m.subCounty);
    console.log('BloodType:', m.bloodType);
    console.log('Week:', m.weekOfPregnancy);
  });
  mongoose.disconnect();
}).catch(e => { console.error(e.message); process.exit(1); });
