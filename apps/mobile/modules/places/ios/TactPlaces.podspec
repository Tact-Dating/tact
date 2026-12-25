Pod::Spec.new do |s|
  s.name           = 'TactPlaces'
  s.version        = '1.0.0'
  s.summary        = 'Finds places by their name'
  s.description    = 'Finds places to meet, and says what a place on the map is called'
  s.author         = 'Tact'
  s.homepage       = 'https://tact.dating'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.swift"
end
