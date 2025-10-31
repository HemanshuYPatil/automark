// app/tabs/_layout.tsx
import { Tabs } from "expo-router";
import { Ionicons, Octicons, FontAwesome, FontAwesome6 } from "@expo/vector-icons";
import { View } from "react-native";

export default function Layout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: "#ffffff",
        tabBarInactiveTintColor: "#666666",
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#212528",
          borderTopWidth: 0,
          height: 80,
          paddingBottom: 20,
          paddingTop: 15,
          paddingHorizontal: 30,
          marginHorizontal: 30,
          marginBottom: 20,
          borderRadius: 40,
          position: "absolute",
          shadowColor: "#000",
          shadowOffset: {
            width: 0,
            height: 8,
          },
          shadowOpacity: 0.15,
          shadowRadius: 20,
          elevation: 20,
        },
        tabBarLabelStyle: {
          display: "none",
        },
        tabBarItemStyle: {
          paddingVertical: 5,
        },
        tabBarIcon: ({ color, size, focused }) => {
          let iconSize = 24;
          let IconComponent;
          let iconName;
          
          if (route.name === "home") {
            IconComponent = Octicons;
            iconName = "home";
          } else if (route.name === "scan") {
            IconComponent = Ionicons;
            iconName = "scan";
          } else if (route.name === "paper") {
            IconComponent = FontAwesome6;
            iconName = "newspaper";
          }
          else if (route.name === "submission") {
           IconComponent = Ionicons;
            iconName = "scan";
          }
          
          if (focused) {
            return (
              <View style={{
                backgroundColor: "#ffffff",
                borderRadius: 25,
                width: 50,
                height: 50,
                justifyContent: "center",
                alignItems: "center",
              }}>
                <IconComponent
                  name={iconName}
                  size={iconSize}
                  color="#000000"
                />
              </View>
            );
          }
          
          return (
            <IconComponent
              name={iconName}
              size={iconSize}
              color={color}
            />
          );
        },
      })}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
        }}
      />
     
      <Tabs.Screen
        name="submission"
        options={{
          title: "Ask Foxy",
        }}
      />
      <Tabs.Screen
        name="paper"
        options={{
          title: "Ask Foxy",
        }}
      />
       
    </Tabs>
  );
}
