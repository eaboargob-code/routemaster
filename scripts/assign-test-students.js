const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: 'routemaster-admin-k1thy'
  });
}

const db = admin.firestore();

async function assignTestStudents() {
  try {
    console.log('Starting to assign test students to routes and buses...');
    
    // Get the first school
    const schoolsSnapshot = await db.collection('schools').limit(1).get();
    if (schoolsSnapshot.empty) {
      console.log('No schools found');
      return;
    }
    
    const schoolId = schoolsSnapshot.docs[0].id;
    console.log(`Using school: ${schoolId}`);
    
    // Get routes and buses for this school
    const routesSnapshot = await db.collection(`schools/${schoolId}/routes`).limit(3).get();
    const busesSnapshot = await db.collection(`schools/${schoolId}/buses`).limit(3).get();
    
    if (routesSnapshot.empty || busesSnapshot.empty) {
      console.log('No routes or buses found for this school');
      return;
    }
    
    const routes = routesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const buses = busesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    
    console.log(`Found ${routes.length} routes and ${buses.length} buses`);
    
    // Get students for this school
    const studentsSnapshot = await db.collection(`schools/${schoolId}/students`).get();
    
    if (studentsSnapshot.empty) {
      console.log('No students found for this school');
      return;
    }
    
    console.log(`Found ${studentsSnapshot.size} students`);
    
    // Assign students to routes and buses
    const batch = db.batch();
    let assignedCount = 0;
    
    studentsSnapshot.docs.forEach((studentDoc, index) => {
      const routeIndex = index % routes.length;
      const busIndex = index % buses.length;
      
      const assignedRouteId = routes[routeIndex].id;
      const assignedBusId = buses[busIndex].id;
      
      batch.update(studentDoc.ref, {
        assignedRouteId,
        assignedBusId,
        routeName: routes[routeIndex].name,
        busCode: buses[busIndex].busCode
      });
      
      assignedCount++;
      console.log(`Assigning student ${studentDoc.id} to route ${routes[routeIndex].name} and bus ${buses[busIndex].busCode}`);
    });
    
    await batch.commit();
    console.log(`Successfully assigned ${assignedCount} students to routes and buses`);
    
  } catch (error) {
    console.error('Error assigning students:', error);
  }
}

// Run the script
assignTestStudents().then(() => {
  console.log('Assignment complete');
  process.exit(0);
}).catch((error) => {
  console.error('Script failed:', error);
  process.exit(1);
});